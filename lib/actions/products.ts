"use server";

import { storefrontCache } from "@/lib/storefront-cache";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import {
  createProduct as createProductRow,
  deleteProduct as deleteProductRow,
  getProduct,
  listProducts,
  updateProduct as updateProductRow,
  updateProductField as updateProductFieldRow,
} from "@/lib/admin-api";
import type { ProductInput, QuickField } from "@/lib/admin-api";
import { requireAdminRole, requireAdminUser } from "@/lib/supabase/guards";
import { firstError, productEditSchema, productInputSchema, quickFieldEditSchema } from "@/lib/validation";

/**
 * ============================================================================
 * Server actions for the admin product pages.
 * ============================================================================
 *
 * A server action is a public HTTP endpoint. Whatever renders a form can have its
 * `action` attribute invoked by anything that can reach the URL, so every function
 * here assumes its arguments are hostile:
 *
 *   1. **Check the session** — `requireAdminUser()` first, before touching arguments.
 *      An unauthenticated call must not even reach the validator, let alone the
 *      database.
 *   2. **Validate with Zod** — the client's copy of the same schema is for
 *      convenience, not enforcement.
 *   3. **Only then call `lib/admin-api.ts`**, which is the only thing that talks to
 *      the database.
 *
 * Nothing here talks to Supabase directly, and nothing returns an `Error` object or a
 * raw Postgres message. Callers get `{ ok, data }` or `{ ok, error }` with a sentence
 * they can put on screen.
 */

/**
 * The shape every action returns. `data` is only present when `ok` is true.
 *
 * `warning` is for a write that committed but whose follow-up work (refreshing
 * the shop's cache) did not. The change is saved, so it is never an error; it is
 * a sentence the admin can be shown alongside the success.
 */
export type ActionResult<T> =
  | { ok: true; data: T; warning?: string }
  | { ok: false; error: string };

/** Shown when a save committed but the shop's cache could not be refreshed. The
    cached catalogue expires on its own within about 30 seconds. */
const SHOP_REFRESH_WARNING = "Saved. The shop may show the previous version for up to a minute.";

/**
 * A Postgres error, turned into something worth showing a person.
 *
 * The raw message from PostgREST is developer text: "duplicate key value violates
 * unique constraint products_slug_key". That is accurate and useless on a screen.
 * The two cases an admin will actually hit get a sentence; anything else is logged in
 * full and reported generically, because an unexpected database error should be
 * diagnosed from the server log, not from a toast.
 */
function explain(error: unknown, context: string): string {
  if (error instanceof ValidationError) return error.message;

  const databaseError = error instanceof Error ? error.cause ?? error : error;
  const { code = "", message = String(databaseError) } =
    (databaseError ?? {}) as { code?: string; message?: string };

  console.error(`[admin/products] ${context}:`, error);

  if (message === "website_edit_stale") return "This product changed after you opened it. Reopen the editor before saving.";
  if (message === "website_colour_removal_disabled") return "Saved colours are retained to protect POS history. You can remove individual photos.";
  if (message === "website_invalid_colour") return "A colour no longer belongs to this product. Reopen the editor and try again.";
  if (message === "website_image_association_failed") return "The photographs could not be linked. No product changes were saved.";
  if (code === "P0002") return "This product no longer exists.";
  if (context === "updateProduct" && (code === "PGRST202" || code === "42883")) {
    return "Safe product editing is unavailable until the database update is installed. No product changes were saved.";
  }

  if (code === "23505" || /duplicate key value violates unique constraint/i.test(message)) {
    /* A create retried after its first attempt committed reuses the same id. */
    if (/products_pkey/.test(message)) {
      return "This product was already created. Open it from the product list.";
    }
    if (/idx_products_barcode/.test(message)) {
      return "That product code is already assigned to another product.";
    }
    if (/products_slug_key/.test(message)) {
      return "That URL slug is already in use. Pick another — the name can stay the same.";
    }
    if (/product_colors_product_id_color_name_key/.test(message)) {
      return "Two of the colours have the same name. Give each one a distinct name.";
    }
    return "One of those values is already used by another product.";
  }

  if (code === "23503" || /foreign key violation/i.test(message)) {
    if (context === "deleteProduct") return "This product has linked records and cannot be deleted.";
    return "A selected category or linked record prevented this save. Reopen the editor and check the product details.";
  }

  if (code === "23514" || /violates check constraint/i.test(message)) {
    return "One of the values is outside what the database allows. Check the category, price and discount.";
  }

  if (code === "42501" || /row-level security|permission denied/i.test(message)) {
    return "You do not have permission to make this change.";
  }

  return "Something went wrong saving that. The details are in the server log.";
}

/** What a write hands back: its data, and a warning if a follow-up failed. */
type Saved<T> = { data: T; warning?: string };

/**
 * Auth, then delegate. Keeps the actions from repeating themselves.
 *
 * Anything that throws in here is reported as a failure, so `run` must only throw
 * for things that really did stop the change: auth, validation and the database
 * write itself. Work after the write goes through `followUp`, which cannot throw.
 */
async function guardedSave<T>(
  what: string,
  run: () => Promise<Saved<T>>,
  authorize = requireAdminUser,
): Promise<ActionResult<T>> {
  try {
    await authorize();
    const { data, warning } = await run();
    return warning ? { ok: true, data, warning } : { ok: true, data };
  } catch (error) {
    /* A thrown redirect from `requireAdminUser` is not an error to report — it is
       navigation, and re-wrapping it would turn a redirect into a toast. */
    if (isRedirect(error)) throw error;
    return { ok: false, error: explain(error, what) };
  }
}

/** `guardedSave` for reads and for writes with no follow-up. */
async function guarded<T>(
  what: string,
  run: () => Promise<T>,
  authorize = requireAdminUser,
): Promise<ActionResult<T>> {
  return guardedSave(what, async () => ({ data: await run() }), authorize);
}

/**
 * Work that runs after a write has committed: cache invalidation and read-backs.
 *
 * The change is already in the database, so a failure here is logged and handed
 * back as `ok: false` for the caller to turn into a warning. It must never become
 * "did not save": that invites a retry, and the retry carries the edit snapshot
 * from before this save, which the database now rightly rejects as stale.
 */
async function followUp<T>(
  what: string,
  step: string,
  run: () => T | Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    console.error(`[admin/products] ${what}: saved, but ${step} failed:`, error);
    return { ok: false };
  }
}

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

export async function createProductAction(
  input: unknown,
  productId?: string,
): Promise<ActionResult<unknown>> {
  return guarded("createProduct", async () => {
    const parsed = productInputSchema.safeParse(input);
    if (!parsed.success) {
      const { message } = firstError(parsed.error);
      throw new ValidationError(message);
    }

    const id = z.uuid().optional().safeParse(productId);
    if (!id.success) throw new ValidationError("Invalid product ID.");

    const createdId = await createProductRow(parsed.data as ProductInput, id.data);

    /* Committed. Nothing below may report the product as unsaved. */
    const shop = await followUp("createProduct", "the shop refresh", revalidateShop);
    const product = await followUp("createProduct", "the read-back", () => getProduct(createdId));

    return {
      data: (product.ok && product.value) || { id: createdId },
      warning: shop.ok ? undefined : SHOP_REFRESH_WARNING,
    };
  });
}

export async function updateProductAction(
  id: string,
  input: unknown,
): Promise<ActionResult<unknown>> {
  return guarded("updateProduct", async () => {
    if (!z.uuid().safeParse(id).success) throw new ValidationError("Invalid product ID.");

    const parsed = productEditSchema.safeParse(input);
    if (!parsed.success) {
      const { message } = firstError(parsed.error);
      throw new ValidationError(message);
    }

    /* One atomic RPC: every edit commits or none does. */
    const updated = await updateProductRow(id, parsed.data);

    /* Committed. Separate follow-ups, so one failing does not skip the other. */
    const shop = await followUp("updateProduct", "the shop refresh", revalidateShop);
    const page = await followUp("updateProduct", "the product page refresh", () =>
      revalidateProductPage(parsed.data.category, parsed.data.slug),
    );

    return {
      data: updated,
      warning: shop.ok && page.ok ? undefined : SHOP_REFRESH_WARNING,
    };
  }, () => requireAdminRole("owner"));
}

export async function deleteProductAction(id: string): Promise<ActionResult<null>> {
  return guardedSave("deleteProduct", async () => {
    if (!id) throw new ValidationError("No product was named to delete.");

    await deleteProductRow(id);

    /* Deleted. A failed cache refresh must not report the delete as failed. */
    const shop = await followUp("deleteProduct", "the shop refresh", revalidateShop);
    return { data: null, warning: shop.ok ? undefined : SHOP_REFRESH_WARNING };
  });
}

/**
 * The inline discount / featured / active edit.
 *
 * Stock is deliberately absent: it belongs to one colourway, and a single table
 * cell cannot represent six colours with different counts. That value is edited
 * on the product form instead.
 *
 * Every field changes the public catalogue projection.
 */
export async function updateFieldAction(
  id: string,
  field: unknown,
  value: unknown,
): Promise<ActionResult<unknown>> {
  return guardedSave("updateProductField", async () => {
    if (!id) throw new ValidationError("No product was named to update.");

    const parsed = quickFieldEditSchema.safeParse({ field, value });
    if (!parsed.success) {
      const { message } = firstError(parsed.error);
      throw new ValidationError(message);
    }

    /* `discount_percent` is an integer column. A table cell can hand over a
       string, and Postgres will refuse a text value for an integer column with an
       error nobody wants to read — so the range is re-checked here rather than
       trusted. `updateProductField` coerces; this refuses the values that have no
       business existing. */
    const numeric = parsed.data.value;
    if (typeof numeric === "number") {
      if (!Number.isInteger(numeric) || numeric < 0) {
        throw new ValidationError("Enter a whole number of zero or more.");
      }
      if (parsed.data.field === "discount_percent" && numeric > 99) {
        throw new ValidationError("A discount must be under 100.");
      }
    }

    await updateProductFieldRow(id, parsed.data.field as QuickField, numeric);

    /* Committed. The table re-reads itself with `router.refresh()` after every
       save, so neither the admin refresh nor the read-back can leave it showing
       the wrong value; only the shop refresh is worth a warning. */
    const shop = await followUp("updateProductField", "the shop refresh", revalidateShop);
    await followUp("updateProductField", "the admin refresh", () => revalidatePath("/admin", "layout"));
    const product = await followUp("updateProductField", "the read-back", () => getProduct(id));

    return {
      data: product.ok ? product.value : null,
      warning: shop.ok ? undefined : SHOP_REFRESH_WARNING,
    };
  });
}

/** Read-side helpers the admin's client components call. Auth-checked like writes. */
export async function listProductsAction(filters?: {
  category?: "bag" | "shoe" | "belt";
  search?: string;
}): Promise<ActionResult<unknown>> {
  return guarded("listProducts", async () => listProducts(filters));
}

export async function getProductAction(id: string): Promise<ActionResult<unknown>> {
  return guarded("getProduct", async () => {
    if (!id) throw new ValidationError("No product was named.");
    return getProduct(id);
  });
}

/**
 * A validation failure, marked so `explain` can pass the sentence through untouched.
 *
 * Without this, a Zod message would be logged and then replaced by the generic
 * "something went wrong", which is exactly backwards: the validation message is the
 * one the person can act on.
 */
class ValidationError extends Error {
  override name = "ValidationError";
}

function revalidateShop() {
  updateTag(storefrontCache.catalogue.tag);
  revalidatePath("/sitemap.xml");
}

/** The shop path a product lives at, from its category and slug. */
function revalidateProductPage(category: "bag" | "shoe" | "belt", slug: string) {
  revalidatePath(`/${category === "belt" ? "belts" : category === "shoe" ? "shoes" : "bags"}/${slug}`);
}
