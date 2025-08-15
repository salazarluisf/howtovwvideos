import Image from "next/image";
import Link from "next/link";
import { formatNumber } from "@/lib/utils/formatters";
import { ChannelForPublic } from "@/app/(public)/channel/_actions/channelActions";

interface ChannelGridProps {
  channels: ChannelForPublic[];
  title?: string;
}

export default function ChannelGrid({ channels, title }: ChannelGridProps) {
  if (!channels || channels.length === 0) {
    return null;
  }

  return (
    <section className="pb-8 md:pb-12 mb-10">
      <div className="container mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold text-center mb-6 md:mb-8 text-neutral-800 dark:text-neutral-100">
          {title || "Popular Channels"}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-7 sm:gap-9">
          {channels.map((channel) => (
            <Link
              key={channel.id}
              href={`/channel/${channel.slug}`}
              className="group flex flex-col items-center text-center"
            >
              <div className="relative w-30 h-30 mb-3.5">
                {channel.thumbnailUrl ? (
                  <Image
                    src={channel.thumbnailUrl}
                    alt={`${channel.name} channel thumbnail`}
                    fill
                    className="rounded-full object-cover group-hover:scale-105 transition-transform duration-300"
                    sizes="120px"
                  />
                ) : (
                  <div className="w-full h-full rounded-full bg-neutral-100 dark:bg-neutral-700 flex items-center justify-center text-neutral-400">
                    No image
                  </div>
                )}
              </div>
              <h3 className="font-medium text-sm mb-1 line-clamp-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                {channel.name}
              </h3>
              <div className="text-xs text-neutral-600 dark:text-neutral-400 space-y-0.5">
                {channel.subscriberCount && (
                  <div>
                    <span className="font-medium">
                      {formatNumber(channel.subscriberCount)}
                    </span>{" "}
                    subs
                  </div>
                )}
                <div>
                  <span className="font-medium">
                    {formatNumber(channel.videoCount)}
                  </span>{" "}
                  videos
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
