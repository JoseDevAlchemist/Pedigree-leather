import { listAllCategoriesAction } from "@/lib/actions/categories";
import { CategoriesList } from "@/components/admin/CategoriesList";

export default async function AdminCategoriesPage() {
  const result = await listAllCategoriesAction();

  if (!result.ok) {
    return (
      <section>
        <h2 className="font-serif text-2xl font-semibold text-foreground">Categories</h2>
        <p role="alert" className="mt-2 text-sm text-foreground">
          Categories could not load. Reload this page to try again.
        </p>
      </section>
    );
  }

  return <CategoriesList initialCategories={result.data} />;
}
