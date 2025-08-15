"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { Channel, VideoPlatform } from "@generated/prisma";
import slugify from "slugify";
import { revalidatePath } from "next/cache";

// Validation schema for channel data
const channelSchema = z.object({
  name: z.string().min(1, "Name is required"),
  platformChannelId: z.string().min(1, "Platform Channel ID is required"),
  url: z.string().url("Invalid URL").min(1, "URL is required"),
  thumbnailUrl: z.string().url("Invalid URL").optional(),
  subscriberCount: z.number().optional(),
  videoCount: z.number().optional(),
  description: z.string().optional(),
});

type ChannelFormData = z.infer<typeof channelSchema>;

// Response type for channel actions
interface ActionResponse<T> {
  success: boolean;
  message?: string;
  error?: string;
  data?: T;
}

// Get all channels
export async function getChannels(): Promise<ActionResponse<Channel[]>> {
  try {
    const channels = await prisma.channel.findMany({
      include: {
        _count: {
          select: {
            videos: true,
          },
        },
      },
      orderBy: { name: "asc" },
    });

    // Map the channels to include the actual video count
    const channelsWithVideoCount = channels.map((channel) => ({
      ...channel,
      videoCount: channel._count.videos,
    }));

    return { success: true, data: channelsWithVideoCount };
  } catch (error) {
    console.error("Error fetching channels:", error);
    return {
      success: false,
      error: "Failed to fetch channels",
    };
  }
}

// Get channel by ID
export async function getChannelById(
  id: number,
): Promise<ActionResponse<Channel>> {
  try {
    const channel = await prisma.channel.findUnique({
      where: { id },
    });

    if (!channel) {
      return {
        success: false,
        error: "Channel not found",
      };
    }

    return { success: true, data: channel };
  } catch (error) {
    console.error("Error fetching channel:", error);
    return {
      success: false,
      error: "Failed to fetch channel",
    };
  }
}

// Add a new channel
export async function addChannel(
  data: ChannelFormData,
): Promise<ActionResponse<Channel>> {
  try {
    // Validate input data
    const validationResult = channelSchema.safeParse(data);
    if (!validationResult.success) {
      return {
        success: false,
        error: "Invalid channel data",
      };
    }

    // Check if channel with same platformChannelId already exists
    const existingChannel = await prisma.channel.findUnique({
      where: {
        platform_platformChannelId: {
          platform: VideoPlatform.YOUTUBE,
          platformChannelId: data.platformChannelId,
        },
      },
    });

    if (existingChannel) {
      return {
        success: false,
        error: "A channel with this Platform Channel ID already exists",
      };
    }

    // Create new channel
    const channel = await prisma.channel.create({
      data: {
        name: data.name,
        platform: VideoPlatform.YOUTUBE,
        platformChannelId: data.platformChannelId,
        slug: slugify(data.name, { lower: true, strict: true }),
        url: data.url,
        thumbnailUrl: data.thumbnailUrl || undefined,
        subscriberCount: data.subscriberCount || 0,
        videoCount: data.videoCount || 0,
        description: data.description || undefined,
      },
    });

    return { success: true, data: channel };
  } catch (error) {
    console.error("Error adding channel:", error);
    return {
      success: false,
      error: "Failed to add channel",
    };
  }
}

// Update an existing channel
export async function updateChannel(
  id: number,
  data: ChannelFormData,
): Promise<ActionResponse<Channel>> {
  try {
    // Validate input data
    const validationResult = channelSchema.safeParse(data);
    if (!validationResult.success) {
      return {
        success: false,
        error: "Invalid channel data",
      };
    }

    // Check if channel exists
    const existingChannel = await prisma.channel.findUnique({
      where: { id },
    });

    if (!existingChannel) {
      return {
        success: false,
        error: "Channel not found",
      };
    }

    // Check if another channel with the same platformChannelId exists
    if (data.platformChannelId !== existingChannel.platformChannelId) {
      const duplicateChannel = await prisma.channel.findUnique({
        where: {
          platform_platformChannelId: {
            platform: VideoPlatform.YOUTUBE,
            platformChannelId: data.platformChannelId,
          },
        },
      });

      if (duplicateChannel) {
        return {
          success: false,
          error: "A channel with this Platform Channel ID already exists",
        };
      }
    }

    // Update channel
    const channel = await prisma.channel.update({
      where: { id },
      data: {
        name: data.name,
        slug: slugify(data.name, { lower: true, strict: true }),
        platform: VideoPlatform.YOUTUBE,
        platformChannelId: data.platformChannelId,
        url: data.url,
        thumbnailUrl: data.thumbnailUrl || undefined,
        subscriberCount: data.subscriberCount || 0,
        videoCount: data.videoCount || 0,
        description: data.description || undefined,
      },
    });

    return { success: true, data: channel };
  } catch (error) {
    console.error("Error updating channel:", error);
    return {
      success: false,
      error: "Failed to update channel",
    };
  }
}

// Delete a channel
export async function deleteChannel(id: number): Promise<ActionResponse<null>> {
  try {
    // Check if channel exists
    const existingChannel = await prisma.channel.findUnique({
      where: { id },
    });

    if (!existingChannel) {
      return {
        success: false,
        error: "Channel not found",
      };
    }

    // Delete channel
    await prisma.channel.delete({
      where: { id },
    });

    return { success: true };
  } catch (error) {
    console.error("Error deleting channel:", error);
    return {
      success: false,
      error: "Failed to delete channel",
    };
  }
}

// Bulk delete channels
export async function bulkDeleteChannels(
  ids: number[],
): Promise<ActionResponse<null>> {
  if (!ids || ids.length === 0) {
    return {
      success: false,
      error: "No channel IDs provided for deletion.",
    };
  }

  try {
    const result = await prisma.channel.deleteMany({
      where: {
        id: { in: ids },
      },
    });

    return {
      success: true,
      message: `${result.count} channel(s) deleted successfully.`,
    };
  } catch (error) {
    console.error("Failed to bulk delete channels:", error);
    return {
      success: false,
      error: "An error occurred while deleting channels.",
    };
  }
}

// Calculate channel popularity score
export async function calculateChannelPopularityScore(
  channelId: number,
): Promise<{
  success: boolean;
  newScore?: number | null;
  message: string;
}> {
  try {
    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      include: {
        _count: {
          select: {
            videos: true,
          },
        },
      },
    });

    if (!channel) {
      return {
        success: false,
        message: "Channel not found.",
      };
    }

    // Get count of imported videos (videos that are HowToVW videos)
    const importedVideoCount = await prisma.video.count({
      where: {
        channelId: channelId,
        isHowToVWVideo: true,
        status: "PUBLISHED",
      },
    });

    // Calculate the score using the provided formula
    const subscriberCount = channel.subscriberCount || 0;
    const totalVideos = channel._count.videos;
    const totalViews = channel.viewCount ? Number(channel.viewCount) : 0;

    const score =
      Math.log10(subscriberCount + 1) * 4 + // Weighted subscriber size
      Math.log10(totalViews + 1) * 3 + // Total video views
      Math.log10(totalVideos + 1) * 1.5 + // Channel activity
      Math.log10(importedVideoCount + 1) * 8; // Relevance to your site

    // Update the channel with the new score
    await prisma.channel.update({
      where: { id: channelId },
      data: { popularityScore: parseFloat(score.toFixed(4)) },
    });

    revalidatePath("/admin/channels");
    revalidatePath(`/admin/channels/edit/${channelId}`);

    return {
      success: true,
      newScore: parseFloat(score.toFixed(4)),
      message: "Channel popularity score calculated and updated successfully.",
    };
  } catch (error) {
    console.error(`Error calculating score for channel ${channelId}:`, error);
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "An unknown error occurred during score calculation.",
    };
  }
}

// Bulk calculate popularity scores
export async function bulkCalculatePopularityScores(
  ids: number[],
): Promise<ActionResponse<{ updatedCount: number }>> {
  if (!ids || ids.length === 0) {
    return {
      success: false,
      error: "No channel IDs provided for score calculation.",
    };
  }

  try {
    let updatedCount = 0;
    const errors: string[] = [];

    // Process each channel sequentially to avoid overwhelming the database
    for (const id of ids) {
      const result = await calculateChannelPopularityScore(id);
      if (result.success) {
        updatedCount++;
      } else {
        errors.push(`Channel ${id}: ${result.message}`);
      }
    }

    // Revalidate the channels page
    revalidatePath("/admin/channels");

    return {
      success: true,
      message: `Successfully updated popularity scores for ${updatedCount} channel(s).${
        errors.length > 0
          ? ` Failed to update ${errors.length} channel(s).`
          : ""
      }`,
      data: { updatedCount },
      error: errors.length > 0 ? errors.join("; ") : undefined,
    };
  } catch (error) {
    console.error("Failed to bulk calculate popularity scores:", error);
    return {
      success: false,
      error: "An error occurred while calculating popularity scores.",
    };
  }
}
