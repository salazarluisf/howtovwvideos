"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { importVideosBatch } from "@/app/admin/import-videos/_actions/batchActions";
import { BatchImportResult } from "@/lib/services/batch/batchService";
import { toast } from "sonner";

// Predefined search terms - this will be moved to a config file later
const PREDEFINED_SEARCH_TERMS = [
  "air cooled vw how to",
  "air cooled vw tutorial",
  "air cooled vw repair",
  "vintage vw diy",
  "air cooled vw maintenance",
  "air cooled vw engine rebuild",
  "air cooled vw troubleshooting",
  "vw beetle how to",
  "vw bus how to",
  "vw type 1 repair",
  "vw type 2 restoration",
  "vw ghia diy",
  "vw thing repair",
  "vw type 3 how to",
  "air cooled vw off road build",
  "vw beetle carburetor adjustment",
  "vw air cooled engine timing",
  "vw beetle valve adjustment",
  "vw engine removal tutorial",
  "air cooled vw distributor install",
  "air cooled vw oil change",
  "air cooled vw efi conversion",
  "vw beetle wiring harness install",
  "air cooled vw alternator conversion",
  "vw beetle 6v to 12v",
  "vw bus fuse box wiring",
  "vw beetle drop spindles install",
  "vw bug front end rebuild",
  "vw air cooled brake bleed",
  "vw bus drum to disc conversion",
  "vw beetle floor pan replacement",
  "vw beetle seat upholstery",
  "vw bug headliner install",
  "air cooled vw window install",
  "vw beetle rust repair",
  "vw bus bodywork tutorial",
  "vw beetle clutch replacement",
  "vw bug transaxle removal",
  "vw swing axle vs irs",
  "vw air cooled shifter adjustment",
  "tools for air cooled vw repair",
  "how to tune air cooled vw",
  "vw beetle restoration tips",
  "air cooled vw engine tuning",
  "vw engine compression test",
  "vw beetle full restoration",
  "vw bus resto mod",
  "air cooled vw custom build",
  "vw beetle daily driver build",
  "vw bug frame off restoration",
];

interface SearchResult {
  searchTerm: string;
  status: "pending" | "in-progress" | "completed" | "error";
  results?: BatchImportResult[];
  error?: string;
}

export default function PredefinedBatchImportSection() {
  const [isImporting, setIsImporting] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  const runPredefinedBatchImport = async () => {
    if (isImporting) return;

    setIsImporting(true);
    setSearchResults(
      PREDEFINED_SEARCH_TERMS.map((term) => ({
        searchTerm: term,
        status: "pending",
      })),
    );

    for (let i = 0; i < PREDEFINED_SEARCH_TERMS.length; i++) {
      const searchTerm = PREDEFINED_SEARCH_TERMS[i];

      // Update status to in-progress
      setSearchResults((prev) =>
        prev.map((result, index) =>
          index === i ? { ...result, status: "in-progress" } : result,
        ),
      );

      try {
        const results = await importVideosBatch({
          searchQuery: searchTerm,
          maxResults: 50, // reduce per-run quota; was 100
        });

        // Update with results
        setSearchResults((prev) =>
          prev.map((result, index) =>
            index === i
              ? {
                  ...result,
                  status: "completed",
                  results,
                }
              : result,
          ),
        );

        // Show toast for this search term
        const successCount = results.filter((r) => r.success).length;
        toast.success(`Completed "${searchTerm}"`, {
          description: `${successCount} videos imported successfully.`,
        });
        // If quota exceeded for this term, stop remaining terms
        const quotaError = results.find(
          (r) => !r.success && r.error?.toLowerCase().includes("quota"),
        );
        if (quotaError) {
          toast.error("YouTube quota exceeded. Stopping batch early.");
          break;
        }
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Unknown error";
        setSearchResults((prev) =>
          prev.map((result, index) =>
            index === i
              ? {
                  ...result,
                  status: "error",
                  error: errorMessage,
                }
              : result,
          ),
        );
        toast.error(`Failed to import "${searchTerm}"`, {
          description: errorMessage,
        });
      }
    }

    setIsImporting(false);
    toast.success("Predefined batch import completed", {
      description: "All search terms have been processed.",
    });
  };

  return (
    <Card className="mb-8 gap-2">
      <CardHeader>
        <CardTitle>Predefined Batch Import</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <Button
            onClick={runPredefinedBatchImport}
            disabled={isImporting}
            className="w-full sm:w-auto"
          >
            {isImporting ? "Importing..." : "Run Predefined Batch Import"}
          </Button>

          {searchResults.length > 0 && (
            <div className="mt-4 space-y-2">
              {searchResults.map((result, index) => (
                <div
                  key={index}
                  className="p-3 rounded-lg border bg-card text-card-foreground"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{result.searchTerm}</span>
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-medium ${
                        result.status === "completed"
                          ? "bg-green-100 text-green-800"
                          : result.status === "error"
                            ? "bg-red-100 text-red-800"
                            : result.status === "in-progress"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {result.status === "pending"
                        ? "Pending"
                        : result.status === "in-progress"
                          ? "In Progress"
                          : result.status === "completed"
                            ? "Completed"
                            : "Error"}
                    </span>
                  </div>

                  {result.status === "completed" && result.results && (
                    <div className="mt-2 text-sm">
                      <p>
                        Successfully imported:{" "}
                        {result.results.filter((r) => r.success).length} videos
                      </p>
                      {result.results.some((r) => !r.success) && (
                        <p className="text-red-600">
                          Failed:{" "}
                          {result.results.filter((r) => !r.success).length}{" "}
                          videos
                        </p>
                      )}
                    </div>
                  )}

                  {result.status === "error" && result.error && (
                    <p className="mt-2 text-sm text-red-600">{result.error}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
