import { angleOrder, categoryAngles } from "@/lib/angles";
import type { EditableAdminProduct } from "@/lib/mappers";
import type { Angle, ColorVariant } from "@/lib/types";

/**
 * The photo slots the product form opens a colour with, in their saved order.
 *
 * Saved photos come first, ordered by `sort_order` and then by the category's
 * preferred view order. A colour with no saved photos opens with the category's
 * default slots.
 */
export function savedPhotoSlots(product: EditableAdminProduct, color: ColorVariant): Angle[] {
  const preferredAngles = angleOrder(product.category);
  const savedPhotos = product.editSnapshot.colors.find(({ id }) => id === color.id)?.images ?? [];
  const used = savedPhotos
    .flatMap(({ angle, order }) => {
      const index = preferredAngles.findIndex((candidate) => candidate === angle);
      return index >= 0 && color.images[preferredAngles[index]] ? [{ order, index }] : [];
    })
    .sort((a, b) => a.order - b.order || a.index - b.index)
    .map(({ index }) => preferredAngles[index]);

  return used.length > 0 ? used : categoryAngles(product.category);
}

/** The fields the admin product grid edits in place. */
export type InlineProductEdit = Partial<{
  name: string;
  basePrice: number;
  description: string;
  isWebsitePublished: boolean;
  active: boolean;
  publishToPos: boolean;
}>;

/** The grid card's fields, as they map onto the product form. */
export type InlineCardField = "name" | "basePrice" | "description" | "published" | "publishToPos";

/**
 * One grid-card change as the form's fields.
 *
 * The Website switch: on publishes and switches the product on, or it would
 * stay hidden; off only unpublishes. Off leaves `active` and `publishToPos` as
 * saved, so the product stays in the POS.
 */
export function inlineEditFor(field: InlineCardField | string, value: unknown): InlineProductEdit {
  switch (field) {
    case "name":
      return { name: String(value) };
    case "basePrice":
      return { basePrice: Number(value) };
    case "description":
      return { description: String(value) };
    case "publishToPos":
      return { publishToPos: Boolean(value) };
    case "published":
      return value ? { isWebsitePublished: true, active: true } : { isWebsitePublished: false };
    default:
      return {};
  }
}

/**
 * What the product form would send for this product if it were opened and
 * saved untouched, with `patch` applied on top.
 *
 * The grid's inline edits go through `updateProductAction` and
 * `productEditSchema`, the same action and rules as the form, so a quick edit
 * cannot save something the form would refuse. Colours and photos are sent
 * exactly as the form sends them, so a name change leaves them alone.
 * `expected` is the snapshot the database checks for a stale edit.
 */
export function productEditPayload(product: EditableAdminProduct, patch: InlineProductEdit = {}) {
  return {
    name: product.name,
    slug: product.slug,
    description: product.description,
    category: product.category,
    categoryId: product.categoryId,
    basePrice: product.basePrice,
    barcode: product.barcode ?? "",
    publishToPos: product.publishToPos,
    basePriceUsd: product.basePriceUsd ?? null,
    discountPercent: product.discountPercent,
    featured: product.featured,
    active: product.active,
    expected: product.editSnapshot,
    isWebsitePublished: product.isWebsitePublished,
    colors: product.colors.map((color) => ({
      id: color.id,
      name: color.name,
      hex: color.hex,
      images: savedPhotoSlots(product, color).flatMap((angle) => {
        const url = color.images[angle];
        return url ? [{ angle, url }] : [];
      }),
    })),
    ...patch,
  };
}
