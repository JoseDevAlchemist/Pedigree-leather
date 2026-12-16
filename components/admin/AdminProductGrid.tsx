"use client";

import { useMemo } from "react";

import { PRODUCT_SORT_LABELS, sortProducts } from "@/lib/admin-product-sort";
import type { ProductSort, ProductSortKey } from "@/lib/admin-product-sort";
import type { AdminProduct } from "@/lib/mappers";
import type { inventoryDefaults } from "@/lib/settings-schema";

import { AdminProductCard } from "@/components/admin/AdminProductCard";

/** Cards that load their photo straight away: the first row at four across. */
const EAGER_CARDS = 4;

/**
 * The product list as the shop's cards: one column on a phone, two on a
 * tablet, four on a desktop. Photos below the first row load lazily, and
 * off-screen cards skip rendering work (`content-visibility` on each card), so
 * a catalogue of 80+ stays quick.
 */
export function AdminProductGrid({
  products,
  inventory,
  sort,
}: {
  products: AdminProduct[];
  inventory: typeof inventoryDefaults;
  sort: ProductSort;
}) {
  const sorted = useMemo(() => sortProducts(products, sort), [products, sort]);

  return (
    <ul aria-label="Products" className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
      {sorted.map((product, index) => (
        <AdminProductCard key={product.id} product={product} inventory={inventory} eager={index < EAGER_CARDS} />
      ))}
    </ul>
  );
}

/** Each sort as one menu entry, in both directions. */
const SORT_OPTIONS: { key: ProductSortKey; direction: "asc" | "desc"; label: string }[] = [
  { key: "createdAt", direction: "desc", label: "Newest first" },
  { key: "createdAt", direction: "asc", label: "Oldest first" },
  { key: "name", direction: "asc", label: "Name, A to Z" },
  { key: "name", direction: "desc", label: "Name, Z to A" },
  { key: "basePrice", direction: "asc", label: "Price, low to high" },
  { key: "basePrice", direction: "desc", label: "Price, high to low" },
  { key: "totalStock", direction: "asc", label: "Stock, low to high" },
  { key: "totalStock", direction: "desc", label: "Stock, high to low" },
  { key: "category", direction: "asc", label: `${PRODUCT_SORT_LABELS.category}, A to Z` },
  { key: "category", direction: "desc", label: `${PRODUCT_SORT_LABELS.category}, Z to A` },
];

/** The grid has no column headers, so its sort is a menu. Same state as the table's. */
export function ProductSortSelect({
  sort,
  onChange,
}: {
  sort: ProductSort;
  onChange: (sort: ProductSort) => void;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-muted">
      Sort
      <select
        value={`${sort.key}:${sort.direction}`}
        onChange={(event) => {
          const [key, direction] = event.target.value.split(":") as [ProductSortKey, "asc" | "desc"];
          onChange({ key, direction });
        }}
        className="h-9 cursor-pointer rounded-md border border-border bg-card px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={`${option.key}:${option.direction}`} value={`${option.key}:${option.direction}`}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
