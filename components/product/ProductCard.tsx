"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { angleSpoken, stepIndex } from "@/lib/angles";
import { SoldOutOverlay } from "./SoldOutOverlay";
import { productHref } from "@/lib/category";
import { effectivePrice, formatPrice, hasDiscount } from "@/lib/format";
import { defaultBuyableColor, defaultColorIndex, firstPhotoAngle } from "@/lib/product-photos";
import { useCartStore } from "@/lib/store/cart";
import type { CartItem, Product } from "@/lib/types";

import { useSharedImageTransition } from "@/components/motion/SharedImageTransition";
import { AngleDots } from "@/components/product/AngleDots";
import { ColorSwatches } from "@/components/product/ColorSwatches";
import { DiscountBadge, PriceRow } from "@/components/product/PriceRow";
import { ProductCardPhoto, ProductCardShell } from "@/components/product/ProductCardShell";

type ProductCardProps = {
  product: Product;
  /**
   * Applied to the card itself. The home page's featured rail sets a width here
   * so a carousel card can be larger than a grid card without a second card
   * component.
   */
  className?: string;
  priority?: boolean;
  showDiscountBadge?: boolean;
};

/**
 * A product in the grid.
 *
 * The whole card is one link, built as a stretched overlay rather than a link
 * wrapped around the content — that keeps the swatches independently clickable
 * and focusable, which nesting them inside a link would have made impossible.
 *
 * Angle and colour are local state. The grid is a browsing surface, and pushing
 * six cards' colour choices around as the shopper browses would be noise. The
 * colour they were looking at is handed to the detail page through the shared
 * transition, so the page opens on what they picked.
 *
 * Two densities, one component. Under `sm` the grid is two columns wide, so the
 * card drops its description, tightens its padding and stacks the price above
 * the swatches — a row holding "KES 11,900" and four swatches cannot fit in
 * 141px without wrapping the price mid-number. From `sm` up it is the roomier
 * card the desktop grid was designed around.
 */
export function ProductCard({ product, className = "", priority = false, showDiscountBadge = true }: ProductCardProps) {
  const { capture } = useSharedImageTransition();
  const imageRef = useRef<HTMLDivElement>(null);

  /* Open on a colour that can be bought, photographed if any in-stock one
     is; with nothing in stock, on the first photographed colour. */
  const [colorIndex, setColorIndex] = useState(() => {
    const buyable = defaultBuyableColor(product.colors, product.angles);
    return buyable ? product.colors.indexOf(buyable) : defaultColorIndex(product.colors, product.angles);
  });

  const color = product.colors[colorIndex] ?? product.colors[0];
  /* The overlay follows the colour on show: a sold-out swatch the shopper
     clicks reads "Sold out", and so does a product with nothing left. */
  const soldOut = (color?.stockQuantity ?? 0) <= 0;
  const angleCount = product.angles.length;

  const addItem = useCartStore((state) => state.addItem);

  const handleQuickAdd = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();

    /* Quick add is deliberately colour-blind: it adds the same default colour
       the detail page opens on (in stock, photographed if any in-stock colour
       is), so the line that lands in the cart is the one the shopper would get
       by opening the product and pressing Add to Cart without touching a
       swatch. */
    const defaultColor = defaultBuyableColor(product.colors, product.angles);
    if (!defaultColor) return;

    const firstAngle = firstPhotoAngle(defaultColor, product.angles) ?? product.angles[0];
    const unitPrice = effectivePrice(product.basePrice, product.discountPercent);

    const line: CartItem = {
      productId: product.id,
      slug: product.slug,
      name: product.name,
      colorId: defaultColor.id,
      colorName: defaultColor.name,
      colorHex: defaultColor.hex,
      unitPrice,
      basePrice: product.basePrice,
      quantity: 1,
      stockQuantity: defaultColor.stockQuantity,
      image: defaultColor.images[firstAngle] ?? null,
    };

    addItem(line);
    toast.success("Added to cart");
  };

  const [angleIndex, setAngleIndex] = useState(0);
  const angle = product.angles[angleIndex] ?? product.angles[0];
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  const stepManually = (delta: number) => {
    setAngleIndex((index) => stepIndex(index, delta, angleCount));
  };

  const handleOpen = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (swiped.current && event.detail > 0) {
      swiped.current = false;
      event.preventDefault();
      return;
    }
    /* Let the browser handle modified clicks — they open a new tab, and a new
       tab must not inherit this tab's measured rect. */
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    if (imageRef.current) capture(product.id, imageRef.current, colorIndex);
  };

  return (
    <ProductCardShell
      className={className}
      imageRef={imageRef}
      media={
        <>
          <ProductCardPhoto
            colorId={color.id}
            angle={angle}
            src={color.images[angle] ?? null}
            hex={color.hex}
            colorName={color.name}
            productName={product.name}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority && angleIndex === 0 ? "high" : undefined}
            sizes="(min-width: 1024px) 270px, (min-width: 768px) 33vw, calc(50vw - 22px)"
          />

          {/* Quick add-to-cart. Top right of the image well, as a sibling of the
              photo layer so it is not part of the rect that
              `SharedImageTransition` measures for the card→detail morph. Always
              visible on mobile (there is no hover to reveal it); hidden until
              hover or keyboard focus on desktop, so it does not clutter a grid the
              shopper is only browsing. The discount chip lives top-left so the two
              never collide. */}
          {soldOut && <SoldOutOverlay />}
          <button
            type="button"
            disabled={soldOut}
            onClick={handleQuickAdd}
            aria-label={`Add ${product.name} to cart`}
            className="absolute top-2 right-2 z-10 grid size-11 cursor-pointer place-items-center rounded-full border border-border bg-card p-2 text-foreground transition-[opacity,background-color,transform] duration-200 ease-out opacity-100 hover:bg-background active:scale-95 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 disabled:cursor-not-allowed disabled:opacity-45 sm:top-3 sm:right-3"
          >
            <Plus size={18} strokeWidth={2} aria-hidden="true" />
            <span className="sr-only">{`Add ${product.name} to cart`}</span>
          </button>

          {showDiscountBadge && hasDiscount(product.discountPercent) ? (
            <DiscountBadge
              discountPercent={product.discountPercent}
              className="absolute top-2 left-2 sm:top-3 sm:left-3"
            />
          ) : null}

          {/* Development only. The roll is invisible while it works — the picture
              just changes — so while tuning zones and timings you need to see
              which view is live and where in the sequence you are. The
              `NODE_ENV` check is what keeps it out of the production bundle. */}
          {process.env.NODE_ENV === "development" ? (
            <span
              aria-hidden="true"
              className="absolute bottom-2 left-2 rounded-full bg-charcoal/75 px-2 py-1 font-mono text-[0.625rem] leading-none tabular-nums text-background"
            >
              {angleIndex + 1}/{angleCount} {angle}
            </span>
          ) : null}
        </>
      }
      header={<AngleDots activeIndex={angleIndex} angles={product.angles} align="start" />}
      name={product.name}
      description={product.description}
      price={
        <PriceRow
          basePrice={product.basePrice}
          discountPercent={product.discountPercent}
          stacked
          basePriceUsd={product.basePriceUsd}
        />
      }
      swatches={
        /* Above the stretched link, so it stays clickable and focusable. */
        <ColorSwatches
          colors={product.colors}
          activeColorId={color.id}
          onSelect={(colorId) => {
            setColorIndex(product.colors.findIndex((entry) => entry.id === colorId));
            setAngleIndex(0);
          }}
          className="relative z-10 min-w-0 max-w-full"
        />
      }
    >
      {/* The one link for the whole card. Sits over the content but under the
          swatches, and takes the arrow keys so a keyboard shopper can step
          through every view without leaving the card. The category is part of
          the href so a shoe card does not try to open a bag page. */}
      <Link
        href={productHref(product.category, product.slug)}
        prefetch={false}
        onClick={handleOpen}
        onPointerDown={(event) => {
          swiped.current = false;
          touchStart.current = event.pointerType === "touch" ? { x: event.clientX, y: event.clientY } : null;
        }}
        onPointerCancel={() => { touchStart.current = null; }}
        onPointerUp={(event) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (!start) return;
          const delta = event.clientX - start.x;
          if (Math.abs(delta) < 35 || Math.abs(delta) <= Math.abs(event.clientY - start.y)) return;
          swiped.current = true;
          stepManually(delta < 0 ? 1 : -1);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") {
            event.preventDefault();
            stepManually(1);
          } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            stepManually(-1);
          }
        }}
        className="absolute inset-0 z-[1] touch-pan-y rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <span className="sr-only">
          {`${product.name}, ${formatPrice(product.basePrice)}. View details.`}
        </span>
      </Link>

      {/* The dots above are decorative; this is what announces the state. */}
      <p className="sr-only" aria-live="polite">
        {`Showing ${angleSpoken(angle)} view of ${product.name} in ${color.name}`}
      </p>
    </ProductCardShell>
  );
}