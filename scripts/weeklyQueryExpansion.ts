import "dotenv/config";
import { prisma } from "@/lib/db";
import { batchImportVideos } from "@/lib/services/batch/batchService";

// Seed synonyms for expansion
const HOWTO_SYNONYMS = [
  "how to",
  "tutorial",
  "guide",
  "repair",
  "install",
  "replace",
  "adjust",
  "fix",
  "service",
];

const MODELS = [
  "Beetle",
  "Bug",
  "Type 1",
  "Bus",
  "Type 2",
  "Ghia",
  "Thing",
  "Type 3",
  "Squareback",
  "Fastback",
  "Notchback",
];

async function main() {
  const perQuery = Number(process.env.EXPANSION_MAX_RESULTS || 50);
  const queryLimit = Number(process.env.EXPANSION_QUERY_LIMIT || 40);

  const base = "air cooled vw";
  const queries: string[] = [];
  for (const syn of HOWTO_SYNONYMS) {
    for (const model of MODELS) {
      queries.push(`${base} ${model} ${syn}`);
      if (queries.length >= queryLimit) break;
    }
    if (queries.length >= queryLimit) break;
  }

  // Also expand from top categories and tags in DB
  const topCategories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    take: 10,
  });
  for (const cat of topCategories) {
    for (const syn of HOWTO_SYNONYMS) {
      queries.push(`${base} ${cat.name} ${syn}`);
      if (queries.length >= queryLimit) break;
    }
    if (queries.length >= queryLimit) break;
  }

  let count = 0;
  for (const q of queries) {
    console.log("[expand] Running query:", q);
    const results = await batchImportVideos({
      searchQuery: q,
      maxResults: perQuery,
    });
    const quotaExceeded = results.some(
      (r) => !r.success && (r.error || "").toLowerCase().includes("quota"),
    );
    if (quotaExceeded) {
      console.warn("[expand] Quota exceeded; stopping weekly expansion early.");
      break;
    }
    count++;
  }
  console.log(`[expand] Completed ${count} queries.`);
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error("Weekly query expansion failed:", err);
    process.exit(1);
  });
