"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NavigationVWType } from "@/app/(public)/[vwType]/_actions/vwTypeActions";

const getLinkClassName = (isActive: boolean) => {
  return `block text-sm transition-colors py-1 px-2 rounded-md hover:bg-neutral-200 dark:hover:bg-neutral-700 ${
    isActive
      ? "text-blue-600 dark:text-blue-400 bg-neutral-200 dark:bg-neutral-700 font-medium"
      : "text-neutral-600 hover:text-blue-600 dark:text-neutral-300 dark:hover:text-blue-400 font-medium"
  }`;
};

export default function VWTypeNavigation({
  vwTypes,
}: {
  vwTypes: NavigationVWType[];
}) {
  const pathname = usePathname();
  const [currentVWType, setCurrentVWType] = useState<string>("");

  useEffect(() => {
    // Extract VW type from pathname (e.g., /vwtype/category/slug -> vwtype)
    const pathParts = pathname.split("/");
    const vwType = pathParts[1] || "";
    setCurrentVWType(vwType === "tag" ? "all" : vwType);
  }, [pathname]);

  if (!vwTypes || vwTypes.length === 0) {
    return null;
  }

  const vwTypeLinks = [{ id: 0, name: "All", slug: "all" }, ...vwTypes];

  return (
    <nav className="flex flex-wrap justify-center items-center gap-x-3 gap-y-2 sm:gap-x-4 order-last sm:order-none w-full sm:w-auto">
      {vwTypeLinks.map((item) => (
        <Link
          key={item.id}
          href={`/${item.slug}`}
          className={getLinkClassName(currentVWType === item.slug)}
        >
          {item.name}
        </Link>
      ))}
    </nav>
  );
}
