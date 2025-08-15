import VideoGrid from "@/components/video/VideoGrid";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: `All Videos | ${process.env.NEXT_PUBLIC_SITE_NAME}`,
  description: `Browse all How-To VW videos on ${process.env.NEXT_PUBLIC_SITE_NAME}.`,
  openGraph: {
    title: `All Videos | ${process.env.NEXT_PUBLIC_SITE_NAME}`,
    description: `Browse all How-To VW videos on ${process.env.NEXT_PUBLIC_SITE_NAME}.`,
  },
};

export default async function AllVideosPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const pageSearchParam = (await searchParams)?.page;
  const currentPage =
    pageSearchParam && typeof pageSearchParam === "string"
      ? parseInt(pageSearchParam, 10)
      : 1;
  const validCurrentPage = Math.max(1, isNaN(currentPage) ? 1 : currentPage);

  return (
    <>
      <h1 className="text-3xl font-bold mb-6 sm:mb-8">All Videos</h1>
      <VideoGrid currentPage={validCurrentPage} />
    </>
  );
}
