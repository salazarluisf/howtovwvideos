"use client";

import Link from "next/link";
import { Tag } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NavigationTag } from "@/app/(public)/tag/_actions/tagActions";

const getLinkClassName = (isActive: boolean) => {
  return `inline-block text-sm transition-colors py-1 px-2 rounded-md hover:bg-neutral-200 dark:hover:bg-neutral-700 ${
    isActive
      ? "text-blue-600 dark:text-blue-400 bg-neutral-200 dark:bg-neutral-700 font-medium"
      : "text-neutral-600 hover:text-blue-600 dark:text-neutral-300 dark:hover:text-blue-400"
  }`;
};

export default function PopularTags({ tags }: { tags: NavigationTag[] }) {
  const pathname = usePathname();
  const [currentTag, setCurrentTag] = useState<string>("");

  useEffect(() => {
    // Extract tag from pathname (e.g., /tag/tag-slug -> tag-slug)
    const pathParts = pathname.split("/");
    if (pathParts[1] === "tag") {
      setCurrentTag(pathParts[2] || "");
    } else {
      setCurrentTag("");
    }
  }, [pathname]);

  if (!tags || tags.length === 0) {
    return null;
  }

  const tagsWithSlugs = tags.filter(
    (tag) =>
      tag.slug !== null && tag.slug !== undefined && tag.slug.trim() !== "",
  );

  if (tagsWithSlugs.length === 0) {
    return null;
  }

  return (
    <div className="mb-8">
      <h3 className="text-lg font-semibold mb-3 text-neutral-800 dark:text-neutral-100 flex items-center">
        <Tag className="mr-2 h-5 w-5" /> Popular Tags
      </h3>
      <div className="flex flex-wrap gap-2">
        {tagsWithSlugs.map((tag) => {
          if (!tag.slug) return null;

          const isActive = currentTag === tag.slug;

          return (
            <Link
              key={tag.id}
              href={`/tag/${tag.slug}`}
              className={getLinkClassName(isActive)}
            >
              {tag.name}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
