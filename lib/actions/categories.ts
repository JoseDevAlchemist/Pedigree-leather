"use server";

/**
 * Server actions for category management.
 *
 * Guarded with `requireAdminRole("owner")` — only the shop owner can create, update,
 * or reorder categories. Writes go through `lib/categories-api.ts`, which
 * uses the service-role client.
 */

import { storefrontCache } from "@/lib/storefront-cache";
import { revalidatePath, updateTag } from "next/cache";

import {
  createCategory as createCategoryRow,
  reorderCategories as reorderCategoriesRow,
  updateCategory as updateCategoryRow,
} from "@/lib/categories-api";
import { requireAdminRole } from "@/lib/supabase/guards";
import { categorySchema, firstError } from "@/lib/validation";
import type { Category } from "@/lib/types";

const categoryUpdateSchema = categorySchema.pick({ name: true, displayOrder: true });

type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** `redirect()` signals by throwing an error with a private digest property. */
function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

async function guarded<T>(
  run: () => Promise<T>,
  requiredRole: "owner" | "worker" = "owner",
): Promise<ActionResult<T>> {
  try {
    await requireAdminRole(requiredRole);
    return { ok: true, data: await run() };
  } catch (error) {
    if (isRedirect(error)) throw error;
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function createCategoryAction(
  input: unknown,
): Promise<ActionResult<Category>> {
  return guarded(async () => {
    const parsed = categorySchema.safeParse(input);
    if (!parsed.success) {
      const { message } = firstError(parsed.error);
      throw new Error(message);
    }

    const created = await createCategoryRow({
      name: parsed.data.name,
      slug: parsed.data.slug,
      parentId: parsed.data.parentId ?? null,
      displayOrder: parsed.data.displayOrder,
      isActive: parsed.data.isActive,
    });

    if (!created.ok) throw new Error(created.error);

    invalidateCategories();
    return created.category;
  });
}

export async function updateCategoryAction(
  id: string,
  input: unknown,
): Promise<ActionResult<Category>> {
  return guarded(async () => {
    if (!id) throw new Error("No category was named to update.");

    const parsed = categoryUpdateSchema.safeParse(input);
    if (!parsed.success) {
      const { message } = firstError(parsed.error);
      throw new Error(message);
    }

    const updated = await updateCategoryRow(id, parsed.data);
    if (!updated.ok) throw new Error(updated.error);

    invalidateCategories();
    return updated.category;
  });
}

export async function reorderCategoriesAction(
  ids: string[],
): Promise<ActionResult<null>> {
  return guarded(async () => {
    const reordered = await reorderCategoriesRow(ids);
    if (!reordered.ok) throw new Error(reordered.error);

    invalidateCategories();
    return null;
  });
}

/**
 * Categories for the product form's select. A worker can edit products, so this
 * read must not require the owner role — only category *writes* are owner-only.
 */
export async function listCategoriesAction(): Promise<ActionResult<unknown[]>> {
  return guarded(
    async () => {
      const { getCategories } = await import("@/lib/categories-api");
      const categories = await getCategories();
      return categories;
    },
    "worker",
  );
}

/**
 * The admin's full list, including inactive categories. The public
 * `getCategories()` deliberately reads through RLS and only returns active rows,
 * while this screen displays the status of every category.
 */
export async function listAllCategoriesAction(): Promise<ActionResult<Category[]>> {
  return guarded(async () => {
    const { getAllCategories } = await import("@/lib/categories-api");
    try {
      return await getAllCategories();
    } catch (error) {
      console.error("[pedigree/categories] getAllCategories:", error);
      throw new Error("Categories could not load. Reload this page to try again.");
    }
  });
}


function invalidateCategories() {
  updateTag(storefrontCache.categories.tag);
  updateTag(storefrontCache.catalogue.tag);
  revalidatePath("/admin/categories");
  revalidatePath("/(shop)", "layout");
  revalidatePath("/sitemap.xml");
}
