import type { Angle, ColorVariant } from "@/lib/types";

/**
 * Which colour a card or page opens on.
 *
 * Colours arrive sorted by `sort_order` (see `toProduct`), but the first one is
 * often not the one that was photographed: a bag whose Black has no photos yet
 * while Coffee does. Opening on Black would show a placeholder for a product
 * that has real photography, so callers open on the first photographed colour.
 */

type PhotoColor = Pick<ColorVariant, "images">;

/** The first of the product's views this colour has a photo for. */
export function firstPhotoAngle(color: PhotoColor, angles: readonly Angle[]): Angle | undefined {
  return angles.find((angle) => Boolean(color.images[angle]));
}

export function hasPhoto(color: PhotoColor, angles: readonly Angle[]): boolean {
  return firstPhotoAngle(color, angles) !== undefined;
}

/** Index of the first photographed colour, or 0 when none is photographed. */
export function defaultColorIndex(colors: readonly PhotoColor[], angles: readonly Angle[]): number {
  const index = colors.findIndex((color) => hasPhoto(color, angles));
  return index === -1 ? 0 : index;
}

/**
 * The colour to sell by default: in stock, and photographed when any in-stock
 * colour is. Returns undefined when every colour is sold out.
 */
export function defaultBuyableColor<C extends Pick<ColorVariant, "images" | "stockQuantity">>(
  colors: readonly C[],
  angles: readonly Angle[],
): C | undefined {
  const inStock = colors.filter((color) => color.stockQuantity > 0);
  return inStock.find((color) => hasPhoto(color, angles)) ?? inStock[0];
}
