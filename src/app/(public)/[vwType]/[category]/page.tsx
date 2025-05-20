import VideoGrid from "@/components/video/VideoGrid";
import { prisma } from "@/lib/db";
import {
  type VWType as VWTypeModel,
  type Category as CategoryModel,
} from "@generated/prisma";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { cache } from "react";

export const getVWTypeBySlug = cache(
  async (slug: string | undefined): Promise<VWTypeModel | null> => {
    if (!slug) return null;
    try {
      const vwType = await prisma.vWType.findUnique({
        where: { slug },
      });
      return vwType;
    } catch (error) {
      console.error(`Error fetching VWType by slug '${slug}':`, error);
      return null;
    }
  },
);

export const getCategoryBySlug = cache(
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

// Helper function to format Category names (if needed, like VWType)
function formatCategoryName(name: string): string {
  return name;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ vwType: string; category: string }>;
}): Promise<Metadata> {
  const { vwType: vwTypeSlug, category: categorySlug } = await params;
  const [vwTypeData, categoryData] = await Promise.all([
    getVWTypeBySlug(vwTypeSlug),
    getCategoryBySlug(categorySlug),
  ]);

  if (!vwTypeData || !categoryData) {
    return {
      title: "Not Found",
      description: "The requested page could not be found.",
    };
  }

  const categoryName = formatCategoryName(categoryData.name);
  return {
    title: `${vwTypeData.name} ${categoryName} Videos | ${process.env.NEXT_PUBLIC_SITE_NAME}`,
    description: `Browse all ${vwTypeData.name} ${categoryName} videos on ${process.env.NEXT_PUBLIC_SITE_NAME}.`,
    openGraph: {
      title: `${vwTypeData.name} ${categoryName} Videos | ${process.env.NEXT_PUBLIC_SITE_NAME}`,
      description: `Browse all ${vwTypeData.name} ${categoryName} videos on ${process.env.NEXT_PUBLIC_SITE_NAME}.`,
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
      slug: cat.slug as string,
    }));
  } catch (error) {
    console.error(
      "Error fetching Category slugs for generateStaticParams:",
      error,
    );
    return [];
  }
}

export default async function VWTypeCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ vwType: string; category: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { vwType: vwTypeSlug, category: categorySlug } = await params;
  const [vwTypeData, categoryData] = await Promise.all([
    getVWTypeBySlug(vwTypeSlug),
    getCategoryBySlug(categorySlug),
  ]);

  if (!vwTypeData || !categoryData) {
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
      <h1 className="text-3xl font-bold mb-6 sm:mb-8">
        {vwTypeData.name === "All"
          ? `${categoryName} Videos`
          : `${vwTypeData.name} ${categoryName} Videos`}
      </h1>
      <VideoGrid
        currentPage={validCurrentPage}
        vwTypeSlug={vwTypeData.slug}
        categorySlug={categoryData.slug ?? undefined}
      />
    </>
  );
}
