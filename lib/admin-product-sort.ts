/**
 * Sorting for the admin product list, shared by the table and grid views so
 * switching views keeps the same order.
 */

export type ProductSortKey = "name" | "category" | "basePrice" | "totalStock" | "createdAt";

export type ProductSort = { key: ProductSortKey; direction: "asc" | "desc" };

/** Newest first, as the table has always opened. */
export const DEFAULT_PRODUCT_SORT: ProductSort = { key: "createdAt", direction: "desc" };

export const PRODUCT_SORT_LABELS: Record<ProductSortKey, string> = {
  name: "Product",
  category: "Type",
  basePrice: "Price",
  totalStock: "Stock",
  createdAt: "Added",
};

type Sortable = {
  name: string;
  category: string;
  basePrice: number;
  totalStock: number;
  createdAt: string;
};

export function sortProducts<T extends Sortable>(products: readonly T[], sort: ProductSort): T[] {
  const factor = sort.direction === "asc" ? 1 : -1;
  return [...products].sort((a, b) => {
    switch (sort.key) {
      case "name":
        return a.name.localeCompare(b.name) * factor;
      case "category":
        return (a.category + a.name).localeCompare(b.category + b.name) * factor;
      case "basePrice":
        return (a.basePrice - b.basePrice) * factor;
      case "totalStock":
        return (a.totalStock - b.totalStock) * factor;
      case "createdAt":
        return (Date.parse(a.createdAt) - Date.parse(b.createdAt)) * factor;
      default:
        return 0;
    }
  });
}

/**
 * The sort after clicking a column. A new column sorts ascending, which is what
 * a list of names should do; numbers go ascending too, because the person who
 * wants the biggest first will click again.
 */
export function nextProductSort(current: ProductSort, key: ProductSortKey): ProductSort {
  return current.key === key
    ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
    : { key, direction: "asc" };
}
