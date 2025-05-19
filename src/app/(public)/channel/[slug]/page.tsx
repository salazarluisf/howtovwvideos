import VideoGrid from "@/components/video/VideoGrid";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { getChannelBySlug } from "../_actions/channelActions";
import { formatNumber } from "@/lib/utils/formatters";
import Image from "next/image";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const channelSlug = (await params).slug;
  const channelData = await getChannelBySlug(channelSlug);

  if (!channelData) {
    return {
      title: "Channel Not Found",
      description: "The requested channel does not exist.",
    };
  }

  return {
    title: `${channelData.name} Videos | ${process.env.NEXT_PUBLIC_SITE_NAME}`,
    description:
      channelData.description ||
      `Browse all videos from ${channelData.name} on ${process.env.NEXT_PUBLIC_SITE_NAME}.`,
    openGraph: {
      title: `${channelData.name} Videos | ${process.env.NEXT_PUBLIC_SITE_NAME}`,
      description:
        channelData.description ||
        `Browse all videos from ${channelData.name} on ${process.env.NEXT_PUBLIC_SITE_NAME}.`,
      images: channelData.thumbnailUrl
        ? [{ url: channelData.thumbnailUrl }]
        : [],
    },
  };
}

export default async function ChannelPage({ params, searchParams }: Props) {
  const channelSlug = (await params).slug;
  const channelData = await getChannelBySlug(channelSlug);

  if (!channelData) {
    notFound();
  }

  const pageSearchParam = (await searchParams)?.page;
  const currentPage =
    pageSearchParam && typeof pageSearchParam === "string"
      ? parseInt(pageSearchParam, 10)
      : 1;
  // Basic validation for currentPage, ensure it's at least 1
  const validCurrentPage = Math.max(1, isNaN(currentPage) ? 1 : currentPage);

  return (
    <div className="space-y-8">
      {/* Channel Header */}
      <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-center">
        {channelData.thumbnailUrl && (
          <Image
            src={channelData.thumbnailUrl}
            alt={channelData.name}
            width={120}
            height={120}
            className="rounded-full"
          />
        )}
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">{channelData.name}</h1>
          {channelData.description && (
            <p className="text-neutral-600 dark:text-neutral-400">
              {channelData.description}
            </p>
          )}
          <div className="flex flex-wrap gap-4 text-sm text-neutral-600 dark:text-neutral-400">
            <div>
              <span className="font-medium">
                {formatNumber(channelData.videoCount)}
              </span>{" "}
              videos
            </div>
            {channelData.subscriberCount && (
              <div>
                <span className="font-medium">
                  {formatNumber(channelData.subscriberCount)}
                </span>{" "}
                subscribers
              </div>
            )}
            {channelData.url && (
              <a
                href={channelData.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 dark:text-blue-400 hover:underline"
              >
                View Channel
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Videos Grid */}
      <VideoGrid
        currentPage={validCurrentPage}
        itemsPerPage={24}
        searchQuery={`channel:${channelData.slug}`}
      />
    </div>
  );
}
