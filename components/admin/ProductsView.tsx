"use client";

import { Suspense, useState } from "react";
import type { ReactNode } from "react";

import { DEFAULT_PRODUCT_SORT } from "@/lib/admin-product-sort";
import type { ProductSort } from "@/lib/admin-product-sort";
import type { AdminProduct } from "@/lib/mappers";
import type { inventoryDefaults } from "@/lib/settings-schema";

import { AdminProductGrid, ProductSortSelect } from "@/components/admin/AdminProductGrid";
import { ProductFilters } from "@/components/admin/ProductFilters";
import { ProductTable } from "@/components/admin/ProductTable";
import { ProductViewToggle, useProductView } from "@/components/admin/ProductViewToggle";
import { ExchangeRateProvider } from "@/components/product/ExchangeRateContext";

/**
 * The product list, as a table or as the shop's cards.
 *
 * Both layouts share the same rows (filtered on the server through the URL)
 * and the same sort, held here, so switching keeps the tab, the search and
 * the order.
 */
export function ProductsView({
  products,
  inventory,
  counts,
  exchangeRate,
  empty,
}: {
  products: AdminProduct[];
  inventory: typeof inventoryDefaults;
  counts: Record<"all" | "bag" | "shoe" | "belt", number>;
  /** KES per USD, for the cards' approximate dollar price. */
  exchangeRate: number;
  /** Shown instead of the list when nothing matches. */
  empty: ReactNode;
}) {
  const [sort, setSort] = useState<ProductSort>(DEFAULT_PRODUCT_SORT);
  const [view, setView] = useProductView();

  return (
    <>
      {/* `useSearchParams` needs a Suspense boundary above it, or Next refuses to
          render this route statically. */}
      <div className="mt-6">
        <Suspense fallback={<div className="h-11" />}>
          <ProductFilters counts={counts} trailing={<ProductViewToggle view={view} onChange={setView} />} />
        </Suspense>
      </div>

      <div className="mt-4">
        {products.length === 0 ? (
          empty
        ) : view === "grid" ? (
          <>
            <div className="mb-4 flex justify-end">
              <ProductSortSelect sort={sort} onChange={setSort} />
            </div>
            <ExchangeRateProvider rate={exchangeRate}>
              <AdminProductGrid products={products} inventory={inventory} sort={sort} />
            </ExchangeRateProvider>
          </>
        ) : (
          <ProductTable products={products} inventory={inventory} sort={sort} onSortChange={setSort} />
        )}
      </div>
    </>
  );
}
