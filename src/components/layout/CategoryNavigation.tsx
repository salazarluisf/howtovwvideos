"use client";

import Link from "next/link";
import { List } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CategoryBasicInfo } from "@/app/_actions/categoryActions";
export default function CategoryNavigation({
  categories,
}: {
  categories: CategoryBasicInfo[];
}) {
  const pathname = usePathname();
  const [currentVWType, setCurrentVWType] = useState<string>("");

  useEffect(() => {
    // Extract VW type from pathname (e.g., /vwtype/category/slug -> vwtype)
    const pathParts = pathname.split("/");
    const vwType = pathParts[1] || "";
    setCurrentVWType(vwType === "tag" ? "all" : vwType);
  }, [pathname]);

  if (!categories || categories.length === 0) {
    console.log(
      "[CategoryNavigation] No categories provided or categories array is empty.",
    );
    return null;
  }

  const categoriesWithSlugs = categories.filter(
    (category) =>
      category.slug !== null &&
      category.slug !== undefined &&
      category.slug.trim() !== "",
  );

  if (categoriesWithSlugs.length === 0) {
    console.log("[CategoryNavigation] No categories with valid slugs found.");
    return null;
  }

  return (
    <div className="mb-8">
      <h3 className="text-lg font-semibold mb-3 text-neutral-800 dark:text-neutral-100 flex items-center">
        <List className="mr-2 h-5 w-5" /> Categories
      </h3>
      <nav>
        <ul className="space-y-1">
          {categoriesWithSlugs.map((category) => {
            // Ensure category.slug is a non-empty string before using it
            if (!category.slug) return null; // Should be caught by filter, but as a safeguard

            return (
              <li key={category.id}>
                <Link
                  href={`/${currentVWType}/${category.slug}`}
                  className="block text-sm text-neutral-600 hover:text-blue-600 dark:text-neutral-300 dark:hover:text-blue-400 transition-colors py-1 px-2 rounded-md hover:bg-neutral-200 dark:hover:bg-neutral-700"
                >
                  {category.name}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
