import CategoryNavigation from "./CategoryNavigation";
import PopularTags from "./PopularTags";
import SidebarBackButton from "./SidebarBackButton";
import { getAllCategories } from "@/app/_actions/categoryActions";
import { fetchNavigationTags } from "@/app/(public)/tag/_actions/tagActions";

export default async function Sidebar() {
  const [categories, tagsResult] = await Promise.all([
    getAllCategories(),
    fetchNavigationTags(25),
  ]);

  const tags = tagsResult.success ? (tagsResult.data ?? []) : [];

  return (
    <aside className="bg-neutral-100 dark:bg-neutral-800 p-4 rounded-lg shadow-md w-full md:w-64 lg:w-72 space-y-6">
      <SidebarBackButton />
      <CategoryNavigation categories={categories} />
      <PopularTags tags={tags} />
    </aside>
  );
}
