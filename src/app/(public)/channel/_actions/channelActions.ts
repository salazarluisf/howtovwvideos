"use server";

import { prisma } from "@/lib/db";
import { VideoStatus } from "@generated/prisma";
import { ActionResponse } from "@/lib/types";

export interface ChannelForPublic {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  createdAt: Date;
  videoCount: number;
  subscriberCount: number | null;
  thumbnailUrl: string | null;
  url: string | null;
  popularityScore: number | null;
}

// Fetch channel by slug for public page
export async function getChannelBySlug(
  slug: string,
): Promise<ChannelForPublic | null> {
  try {
    const channel = await prisma.channel.findUnique({
      where: { slug },
      include: {
        _count: {
          select: {
            videos: {
              where: {
                status: VideoStatus.PUBLISHED,
                isHowToVWVideo: true,
              },
            },
          },
        },
      },
    });

    if (!channel) {
      return null;
    }

    return {
      id: channel.id,
      name: channel.name,
      slug: channel.slug,
      description: channel.description,
      createdAt: channel.createdAt,
      videoCount: channel._count.videos,
      subscriberCount: channel.subscriberCount,
      thumbnailUrl: channel.thumbnailUrl,
      url: channel.url,
      popularityScore: channel.popularityScore,
    };
  } catch (error) {
    console.error(`Error fetching channel by slug ${slug}:`, error);
    return null;
  }
}

// Fetch all channels for navigation
export async function fetchNavigationChannels(
  limit: number = 20,
): Promise<ActionResponse<ChannelForPublic[]>> {
  try {
    const channelsWithCounts = await prisma.channel.findMany({
      where: {
        videos: {
          some: {
            status: VideoStatus.PUBLISHED,
            isHowToVWVideo: true,
          },
        },
      },
      include: {
        _count: {
          select: {
            videos: {
              where: {
                status: VideoStatus.PUBLISHED,
                isHowToVWVideo: true,
              },
            },
          },
        },
      },
      orderBy: [
        {
          videos: {
            _count: "desc",
          },
        },
        {
          name: "asc",
        },
      ],
      take: limit,
    });

    const navigationChannels: ChannelForPublic[] = channelsWithCounts.map(
      (channel) => ({
        id: channel.id,
        name: channel.name,
        slug: channel.slug,
        description: channel.description,
        createdAt: channel.createdAt,
        videoCount: channel._count.videos,
        subscriberCount: channel.subscriberCount,
        thumbnailUrl: channel.thumbnailUrl,
        url: channel.url,
        popularityScore: channel.popularityScore,
      }),
    );

    return { success: true, data: navigationChannels };
  } catch (error) {
    console.error("Error fetching navigation channels:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return {
      success: false,
      error: errorMessage,
      message: errorMessage,
    };
  }
}

// Fetch popular channels for homepage
export async function getPopularChannels(
  limit: number = 8,
): Promise<ChannelForPublic[]> {
  try {
    const channels = await prisma.channel.findMany({
      where: {
        popularityScore: { not: null },
        videos: {
          some: {
            status: VideoStatus.PUBLISHED,
            isHowToVWVideo: true,
          },
        },
      },
      include: {
        _count: {
          select: {
            videos: {
              where: {
                status: VideoStatus.PUBLISHED,
                isHowToVWVideo: true,
              },
            },
          },
        },
      },
      orderBy: {
        popularityScore: "desc",
      },
      take: limit,
    });

    return channels.map((channel) => ({
      id: channel.id,
      name: channel.name,
      slug: channel.slug,
      description: channel.description,
      createdAt: channel.createdAt,
      videoCount: channel._count.videos,
      subscriberCount: channel.subscriberCount,
      thumbnailUrl: channel.thumbnailUrl,
      url: channel.url,
      popularityScore: channel.popularityScore,
    }));
  } catch (error) {
    console.error("Error fetching popular channels:", error);
    return [];
  }
}
