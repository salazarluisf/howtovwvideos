import { prisma } from "@/lib/db";
import { Prisma, VideoPlatform, VideoStatus } from "@generated/prisma";
import { revalidatePath } from "next/cache";
import {
  getYouTubeTranscript,
  searchYouTubeVideos,
} from "../youtube/youtubeService";
import { analyzeTranscriptWithOpenAI } from "../openai/openaiService";
import { OpenAIAnalysisResponse } from "../openai/openaiService";
import slugify from "slugify";
import { VW_TYPE_SYNONYMS, normalizeToAllowed } from "@/lib/video-utils";

export interface BatchImportResult {
  videoId: string;
  success: boolean;
  message: string;
  error?: string;
}

export interface BatchImportOptions {
  maxResults?: number;
  searchQuery: string;
}

export async function batchImportVideos(
  options: BatchImportOptions,
): Promise<BatchImportResult[]> {
  const { maxResults = 10, searchQuery } = options;
  const results: BatchImportResult[] = [];
  let uncategorizedCategoryId: number | null = null;

  try {
    // Find or create the "Uncategorized" category once
    const uncategorizedCategoryName = "Uncategorized";
    let uncategorizedCat = await prisma.category.findUnique({
      where: { name: uncategorizedCategoryName },
    });
    if (!uncategorizedCat) {
      try {
        uncategorizedCat = await prisma.category.create({
          data: {
            name: uncategorizedCategoryName,
            description: "Videos that could not be automatically categorized.",
          },
        });
        console.log(
          `Created "${uncategorizedCategoryName}" category with ID: ${uncategorizedCat.id}`,
        );
      } catch (e) {
        // Handle potential race condition if another process creates it simultaneously
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === "P2002"
        ) {
          uncategorizedCat = await prisma.category.findUnique({
            where: { name: uncategorizedCategoryName },
          });
        } else {
          console.error(
            `Failed to create "${uncategorizedCategoryName}" category:`,
            e,
          );
        }
      }
    }
    if (uncategorizedCat) {
      uncategorizedCategoryId = uncategorizedCat.id;
    }

    // Fetch existing category names and VWType data (names and slugs) once before the loop
    const categoriesFromDb = await prisma.category.findMany({
      select: { name: true, id: true },
      orderBy: { name: "asc" },
    });
    const existingCategoryNames = categoriesFromDb.map((cat) => cat.name);
    const categoryNameToIdMap = new Map(
      categoriesFromDb.map((cat) => [cat.name.toLowerCase(), cat.id]),
    );

    const allDbVwTypes = await prisma.vWType.findMany({
      select: { name: true, slug: true },
    });
    const availableVWTypeNames = allDbVwTypes.map((vt) => vt.name); // For analyzeTranscriptWithOpenAI
    const vwTypeNameToSlugMap = new Map(
      allDbVwTypes.map((vt) => [vt.name.toLowerCase(), vt.slug]),
    );

    // Search for videos
    const searchResponse = await searchYouTubeVideos(searchQuery, maxResults);
    if (!searchResponse.success || !searchResponse.data) {
      return [
        {
          videoId: "search",
          success: false,
          message: "Failed to search videos",
          error: searchResponse.error,
        },
      ];
    }

    // Process each video
    for (const video of searchResponse.data) {
      try {
        // Check if video already exists
        const existingVideo = await prisma.video.findUnique({
          where: { videoId: video.id },
        });

        if (existingVideo) {
          results.push({
            videoId: video.id,
            success: false,
            message: `Video "${video.title}" already exists in the database.`,
          });
          continue;
        }

        // Heuristics before model call (cheap pre-filter)
        const titleDesc =
          `${video.title} ${video.description || ""}`.toLowerCase();
        const positivePattern =
          /\b(how to|tutorial|guide|install|replace|adjust|fix|repair|rebuild|troubleshooting|service|removal)\b/i;
        const negativePattern =
          /\b(history|vlog|cinematic|soundtrack|music|commercial|advertisement|for sale|compilation|documentary|news)\b/i;
        const hasPositive = positivePattern.test(titleDesc);
        const hasNegative = negativePattern.test(titleDesc);

        if (hasNegative && !hasPositive) {
          const videoCreateData: Prisma.VideoCreateInput = {
            platform: VideoPlatform.YOUTUBE,
            videoId: video.id,
            title: video.title,
            isHowToVWVideo: false,
            sourceKeyword: searchQuery,
            processedAt: new Date(),
            status: VideoStatus.REJECTED,
            processingError:
              "Rejected by heuristics: negative keywords without positive instructional signals.",
          };

          const newVideo = await prisma.video.create({ data: videoCreateData });
          // Log heuristic rejection
          try {
            await prisma.analysisLog.create({
              data: {
                youtubeVideoId: video.id,
                model: "heuristic",
                isHowToVWVideo: false,
                decisionStatus: newVideo.status,
                source: "batch-import-heuristics",
                error:
                  "Rejected by heuristics: negative keywords without positive instructional signals.",
                videoId: newVideo.id,
              },
            });
          } catch (logErr) {
            console.error("Failed to write heuristic analysis log:", logErr);
          }
          results.push({
            videoId: video.id,
            success: true,
            message: `Video "${newVideo.title}" processed by heuristics. Status: ${newVideo.status}.`,
          });
          continue;
        }

        // Get transcript
        const transcriptResult = await getYouTubeTranscript(video.id);
        let transcriptText: string | null = null;
        let openAIAnalysis: OpenAIAnalysisResponse | null = null;
        let isHowToVWVideoFromAnalysis = false;
        let analysisError: string | null = null;

        if (transcriptResult.success && transcriptResult.transcript) {
          transcriptText = transcriptResult.transcript;
        }

        // Fallback to title + description if no transcript available
        const textForAnalysis =
          transcriptText && transcriptText.trim().length > 0
            ? transcriptText
            : [video.title, video.description].filter(Boolean).join("\n\n");

        if (textForAnalysis && textForAnalysis.trim().length > 0) {
          const analysisResult = await analyzeTranscriptWithOpenAI(
            textForAnalysis,
            existingCategoryNames,
            availableVWTypeNames, // Pass fetched names
            video.title,
          );
          if (analysisResult.success && analysisResult.data) {
            openAIAnalysis = analysisResult.data;
            isHowToVWVideoFromAnalysis = analysisResult.data.isHowToVWVideo;
            // Write analysis log (no video yet, so leave videoId null for now)
            try {
              await prisma.analysisLog.create({
                data: {
                  youtubeVideoId: video.id,
                  model: analysisResult.model || "gpt-4o-mini",
                  isHowToVWVideo: openAIAnalysis.isHowToVWVideo,
                  categories: openAIAnalysis.categories
                    ? (openAIAnalysis.categories as unknown as Prisma.JsonArray)
                    : undefined,
                  vwTypes: openAIAnalysis.vwTypes
                    ? (openAIAnalysis.vwTypes as unknown as Prisma.JsonArray)
                    : undefined,
                  tags: openAIAnalysis.tags
                    ? (openAIAnalysis.tags as unknown as Prisma.JsonArray)
                    : undefined,
                  confidence: openAIAnalysis.confidence,
                  promptTokens: analysisResult.usage?.promptTokens,
                  completionTokens: analysisResult.usage?.completionTokens,
                  totalTokens: analysisResult.usage?.totalTokens,
                  decisionStatus: undefined,
                  source: "batch-import-openai",
                },
              });
            } catch (logErr) {
              console.error("Failed to write analysis log:", logErr);
            }
          } else {
            analysisError =
              analysisResult.error ||
              "OpenAI analysis failed for unknown reason.";
            console.warn(
              `OpenAI analysis failed for ${video.id}: ${analysisError}`,
            );
          }
        } else {
          analysisError =
            transcriptResult.error ||
            "No transcript, title, or description available for analysis.";
          console.log(`Insufficient text for analysis for ${video.id}.`);
        }

        // Determine status using confidence gating
        const publishThresholdRaw =
          process.env.BATCH_PUBLISH_CONFIDENCE_THRESHOLD;
        const publishThreshold = publishThresholdRaw
          ? Math.max(0, Math.min(1, Number(publishThresholdRaw)))
          : 0.7; // default
        const confidenceValue =
          typeof openAIAnalysis?.confidence === "number"
            ? openAIAnalysis.confidence
            : undefined;

        let videoStatus: VideoStatus;
        if (isHowToVWVideoFromAnalysis) {
          // If we think it's a how-to VW video, only auto-publish if confidence is high enough
          if (
            typeof confidenceValue === "number" &&
            confidenceValue >= publishThreshold
          ) {
            videoStatus = VideoStatus.PUBLISHED;
          } else {
            videoStatus = VideoStatus.NEEDS_REVIEW;
          }
        } else {
          videoStatus = VideoStatus.REJECTED;
        }

        // Prepare data for video creation
        const videoCreateData: Prisma.VideoCreateInput = {
          platform: VideoPlatform.YOUTUBE,
          videoId: video.id,
          title: video.title,
          isHowToVWVideo: isHowToVWVideoFromAnalysis,
          sourceKeyword: searchQuery,
          processedAt: new Date(),
          status: videoStatus,
          processingError: analysisError,
        };

        if (isHowToVWVideoFromAnalysis) {
          // Populate richer details only if it's a HowToVWVideo
          videoCreateData.description = video.description || "";
          videoCreateData.url = `https://www.youtube.com/watch?v=${video.id}`;
          videoCreateData.thumbnailUrl = video.thumbnailUrl;
          videoCreateData.slug = slugify(video.title, {
            lower: true,
            strict: true,
          });
          videoCreateData.transcript = transcriptText;

          // Handle channel data if available
          if (video.channel) {
            // Only import channel if video will be PUBLISHED
            const willBePublished =
              isHowToVWVideoFromAnalysis &&
              videoStatus === VideoStatus.PUBLISHED;
            if (willBePublished) {
              const channel = video.channel;
              const channelPublishedAtDate = channel.publishedAt
                ? new Date(channel.publishedAt)
                : null;

              try {
                const upsertedChannel = await prisma.channel.upsert({
                  where: {
                    platform_platformChannelId: {
                      platform: channel.platform,
                      platformChannelId: channel.platformId,
                    },
                  },
                  create: {
                    platform: channel.platform,
                    platformChannelId: channel.platformId,
                    name: channel.name,
                    slug: slugify(channel.name, { lower: true, strict: true }),
                    url: channel.url,
                    description: channel.description,
                    thumbnailUrl: channel.thumbnailUrl,
                    customUrl: channel.customUrl,
                    country: channel.country,
                    videoCount: channel.videoCount ?? 0,
                    subscriberCount: channel.subscriberCount ?? 0,
                    viewCount: channel.viewCount
                      ? BigInt(channel.viewCount)
                      : BigInt(0),
                    publishedAt:
                      channelPublishedAtDate &&
                      !isNaN(channelPublishedAtDate.getTime())
                        ? channelPublishedAtDate
                        : null,
                  },
                  update: {
                    name: channel.name,
                    url: channel.url,
                    description: channel.description,
                    thumbnailUrl: channel.thumbnailUrl,
                    customUrl: channel.customUrl,
                    country: channel.country,
                    videoCount: channel.videoCount ?? 0,
                    subscriberCount: channel.subscriberCount ?? 0,
                    viewCount: channel.viewCount
                      ? BigInt(channel.viewCount)
                      : BigInt(0),
                    publishedAt:
                      channelPublishedAtDate &&
                      !isNaN(channelPublishedAtDate.getTime())
                        ? channelPublishedAtDate
                        : null,
                    updatedAt: new Date(),
                  },
                });

                // Connect the video to the channel
                videoCreateData.channel = {
                  connect: { id: upsertedChannel.id },
                };
              } catch (channelError) {
                console.error(
                  "Error upserting channel during batch import:",
                  channelError,
                );
              }
            }

            // Add publishedAt from YouTube video data
            if (
              video.publishedAt &&
              !isNaN(new Date(video.publishedAt).getTime())
            ) {
              videoCreateData.publishedAt = new Date(video.publishedAt);
            }

            // Add popularityScore if it exists and video is published
            if (video.popularityScore !== undefined) {
              videoCreateData.popularityScore = video.popularityScore;
            }

            // Handle categories
            const categoryIdsToLink: number[] = [];
            let categoriesSource: string | undefined;

            if (
              openAIAnalysis?.categories &&
              openAIAnalysis.categories.length > 0
            ) {
              categoriesSource = "batch-import-openai";
              let foundValidCategory = false;

              // Normalize categories to allowed names from DB first
              const normalizedCategoryNames = normalizeToAllowed(
                openAIAnalysis.categories,
                existingCategoryNames,
              );
              for (const name of normalizedCategoryNames) {
                const categoryId = categoryNameToIdMap.get(name.toLowerCase());
                if (categoryId && !categoryIdsToLink.includes(categoryId)) {
                  categoryIdsToLink.push(categoryId);
                  foundValidCategory = true;
                }
              }

              // Only use Uncategorized if no valid categories were found at all
              if (!foundValidCategory && uncategorizedCategoryId) {
                categoryIdsToLink.push(uncategorizedCategoryId);
                categoriesSource = "batch-import-uncategorized-fallback";
                console.log(
                  `Video ${video.id} (${video.title}) had no matching categories out of ${openAIAnalysis.categories.length} suggestions, assigning to "Uncategorized".`,
                );
              }
            } else if (uncategorizedCategoryId) {
              // If no categories were suggested at all, use Uncategorized
              categoryIdsToLink.push(uncategorizedCategoryId);
              categoriesSource = "batch-import-uncategorized-fallback";
              console.log(
                `Video ${video.id} (${video.title}) had no category suggestions, assigning to "Uncategorized".`,
              );
            }

            if (categoryIdsToLink.length > 0 && categoriesSource) {
              videoCreateData.categories = {
                create: categoryIdsToLink.map((catId) => ({
                  category: { connect: { id: catId } },
                  assignedBy: categoriesSource,
                })),
              };
            }

            // Handle VWTypes (similar logic, ensure no erroneous fields are added)
            const vwTypeSlugsToLink: string[] = [];
            let vwTypesSource: string | undefined;

            if (openAIAnalysis?.vwTypes && openAIAnalysis.vwTypes.length > 0) {
              vwTypesSource = "batch-import-openai";
              // Normalize to allowed VW type names using synonyms, then map to slugs
              const normalizedVwTypeNames = normalizeToAllowed(
                openAIAnalysis.vwTypes,
                availableVWTypeNames,
                VW_TYPE_SYNONYMS,
              );
              for (const vwTypeName of normalizedVwTypeNames) {
                const slugToUse = vwTypeNameToSlugMap.get(
                  vwTypeName.toLowerCase(),
                );
                if (slugToUse && !vwTypeSlugsToLink.includes(slugToUse)) {
                  vwTypeSlugsToLink.push(slugToUse);
                }
              }
            }

            if (vwTypeSlugsToLink.length > 0 && vwTypesSource) {
              videoCreateData.vwTypes = {
                create: vwTypeSlugsToLink.map((slug) => ({
                  vwType: { connect: { slug: slug } }, // Connect by slug
                  assignedBy: vwTypesSource,
                })),
              };
            }

            // Handle Tags
            if (
              isHowToVWVideoFromAnalysis &&
              openAIAnalysis?.tags &&
              openAIAnalysis.tags.length > 0
            ) {
              const tagIdsToConnect: number[] = [];
              for (const tagName of openAIAnalysis.tags) {
                if (!tagName || !tagName.trim()) continue;
                const normalizedTagName = tagName.trim();
                const tagSlug = slugify(normalizedTagName, {
                  lower: true,
                  strict: true,
                });

                try {
                  const tag = await prisma.tag.upsert({
                    where: { slug: tagSlug },
                    create: { name: normalizedTagName, slug: tagSlug },
                    update: {},
                  });
                  if (tag) {
                    tagIdsToConnect.push(tag.id);
                  }
                } catch (tagError) {
                  console.error(
                    `Error upserting tag "${normalizedTagName}" (slug: ${tagSlug}):`,
                    tagError,
                  );
                }
              }

              if (tagIdsToConnect.length > 0) {
                videoCreateData.tags = {
                  create: tagIdsToConnect.map((id) => ({
                    tag: { connect: { id } },
                  })),
                };
              }
            }
          }
        }

        const newVideo = await prisma.video.create({ data: videoCreateData });

        // Update last analysis log to include final decision status and link to video
        try {
          await prisma.analysisLog.updateMany({
            where: { youtubeVideoId: video.id, videoId: null },
            data: { decisionStatus: newVideo.status, videoId: newVideo.id },
          });
        } catch (logUpdateErr) {
          console.error(
            "Failed to update analysis log with final decision:",
            logUpdateErr,
          );
        }

        const categoriesLinkedCount = Array.isArray(
          videoCreateData.categories?.create,
        )
          ? videoCreateData.categories.create.length
          : 0;

        results.push({
          videoId: video.id,
          success: true,
          message: `Video "${newVideo.title}" processed. Status: ${newVideo.status}. Categories linked: ${categoriesLinkedCount}.`,
        });
      } catch (error) {
        results.push({
          videoId: video.id,
          success: false,
          message: "Failed to process video",
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    // Revalidate paths
    revalidatePath("/admin/videos");
    revalidatePath("/admin/dashboard");

    return results;
  } catch (error) {
    return [
      {
        videoId: "batch",
        success: false,
        message: "Batch import failed",
        error: error instanceof Error ? error.message : "Unknown error",
      },
    ];
  }
}
