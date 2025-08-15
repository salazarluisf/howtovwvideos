import "dotenv/config";
import { prisma } from "@/lib/db";
import { searchChannelVideos } from "@/lib/services/youtube/youtubeService";
import { batchImportVideos } from "@/lib/services/batch/batchService";

async function main() {
  const maxPerChannel = Number(process.env.CRAWL_MAX_PER_CHANNEL || 50);
  const publishedAfterDays = Number(
    process.env.CRAWL_PUBLISHED_AFTER_DAYS || 7,
  );
  const cutoff = new Date(
    Date.now() - publishedAfterDays * 24 * 60 * 60 * 1000,
  );
  const cutoffIso = cutoff.toISOString();

  // Pick top channels by popularity or recent activity
  const channels = await prisma.channel.findMany({
    orderBy: [{ popularityScore: "desc" }, { subscriberCount: "desc" }],
    take: Number(process.env.CRAWL_CHANNEL_LIMIT || 20),
  });

  for (const ch of channels) {
    if (!ch.platformChannelId) continue;
    console.log(
      `[crawl] Searching channel ${ch.name} (${ch.platformChannelId})`,
    );
    const res = await searchChannelVideos(ch.platformChannelId, maxPerChannel, {
      publishedAfter: cutoffIso,
    });
    if (!res.success || !res.data) {
      console.warn(`[crawl] Channel search failed: ${ch.name}: ${res.error}`);
      if (res.quotaExceeded) break;
      continue;
    }

    // Import by title term to reuse existing batch pipeline (sourceKeyword set per video)
    for (const item of res.data) {
      // Use a highly specific query: title + channel name
      const query = `${item.title} ${ch.name}`;
      try {
        await batchImportVideos({ searchQuery: query, maxResults: 1 });
      } catch (e) {
        console.warn(`[crawl] Import failed for ${item.id}:`, e);
      }
    }
  }
}

main()
  .then(() => {
    console.log("Nightly channel crawl finished.");
    process.exit(0);
  })
  .catch((err) => {
    console.error("Nightly channel crawl failed:", err);
    process.exit(1);
  });
