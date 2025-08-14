import VideoGrid from "@/components/video/VideoGrid";
import { prisma } from "@/lib/db";
import { type Category as CategoryModel } from "@generated/prisma";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { cache } from "react";

const getCategoryBySlug = cache(
  async (slug: string | undefined): Promise<CategoryModel | null> => {
    if (!slug) return null;
    try {
      const category = await prisma.category.findUnique({
        where: { slug },
      });
      return category;
    } catch (error) {
      console.error(`Error fetching Category by slug '${slug}':`, error);
      return null;
    }
  },
);

// Helper function to format Category names
function formatCategoryName(name: string): string {
  return name;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const categorySlug = (await params).category;
  const categoryData = await getCategoryBySlug(categorySlug);

  if (!categoryData) {
    return {
      title: "Not Found",
      description: "The requested category could not be found.",
    };
  }

  const categoryName = formatCategoryName(categoryData.name);
  return {
    title: `All ${categoryName} Videos | ${process.env.NEXT_PUBLIC_SITE_NAME}`,
    description: `Browse all ${categoryName} videos across all VW types on ${process.env.NEXT_PUBLIC_SITE_NAME}.`,
    openGraph: {
      title: `All ${categoryName} Videos | ${process.env.NEXT_PUBLIC_SITE_NAME}`,
      description: `Browse all ${categoryName} videos across all VW types on ${process.env.NEXT_PUBLIC_SITE_NAME}.`,
    },
  };
}

export async function generateStaticParams() {
  try {
    const categories = await prisma.category.findMany({
      select: { slug: true },
      where: { slug: { not: null } }, // Only include categories that have a slug
    });
    return categories.map((cat: { slug: string | null }) => ({
      category: cat.slug as string,
    }));
  } catch (error) {
    console.error(
      "Error fetching Category slugs for generateStaticParams:",
      error,
    );
    return [];
  }
}

export default async function AllCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const categorySlug = (await params).category;
  const categoryData = await getCategoryBySlug(categorySlug);

  if (!categoryData) {
    notFound();
  }

  const pageSearchParam = (await searchParams)?.page;
  const currentPage =
    pageSearchParam && typeof pageSearchParam === "string"
      ? parseInt(pageSearchParam, 10)
      : 1;
  const validCurrentPage = Math.max(1, isNaN(currentPage) ? 1 : currentPage);

  const categoryName = formatCategoryName(categoryData.name);

  return (
    <>
      <h1 className="text-3xl font-bold mb-6 sm:mb-8">{categoryName} Videos</h1>
      <VideoGrid
        currentPage={validCurrentPage}
        categorySlug={categoryData.slug ?? undefined}
      />
    </>
  );
}
