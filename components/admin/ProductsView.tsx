"use client";

import { useState } from "react";

import { DEFAULT_PRODUCT_SORT } from "@/lib/admin-product-sort";
import type { ProductSort } from "@/lib/admin-product-sort";
import type { AdminProduct } from "@/lib/mappers";
import type { inventoryDefaults } from "@/lib/settings-schema";

import { ProductTable } from "@/components/admin/ProductTable";

/**
 * The product list. Owns the sort so it is shared by every layout of the list.
 */
export function ProductsView({
  products,
  inventory,
}: {
  products: AdminProduct[];
  inventory: typeof inventoryDefaults;
}) {
  const [sort, setSort] = useState<ProductSort>(DEFAULT_PRODUCT_SORT);

  return <ProductTable products={products} inventory={inventory} sort={sort} onSortChange={setSort} />;
}
