"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode, Ref } from "react";

import type { Angle } from "@/lib/types";

import { ProductImage } from "@/components/product/ProductImage";

/* Lift is a desktop affordance: a phone has no hover, so a scale that nothing
   can cancel would just fight the tap. */
const cardVariants = {
  rest: { scale: 1 },
  hover: { scale: 1.02 },
} as const;

/* The elevation change is a cross-fade of the shadow token rather than an
   animated box-shadow value, because a shadow cannot be interpolated from
   `var()`. Opacity is compositor-only; box-shadow is not. */
const liftVariants = {
  rest: { opacity: 0 },
  hover: { opacity: 1, transition: { duration: 0.2, ease: "easeOut" } },
} as const;

type ProductCardShellProps = {
  /** Layers for the 3:4 image well. Every one should be `absolute`. */
  media: ReactNode;
  /** Measured by the shop's card→detail transition. */
  imageRef?: Ref<HTMLDivElement>;
  /** Above the name: the shop's angle dots. */
  header?: ReactNode;
  /** Inside the serif `h3`. */
  name: ReactNode;
  /** Between the name and the description. */
  subtitle?: ReactNode;
  /** Inside the two-line description paragraph. */
  description: ReactNode;
  price: ReactNode;
  swatches: ReactNode;
  /** Below the price row, inside the card body. */
  footer?: ReactNode;
  /** After the body: the shop's stretched link and live region. */
  children?: ReactNode;
  className?: string;
  /** Hover scale and shadow. Off where the card holds form controls. */
  lift?: boolean;
  /**
   * The shop hides the description under `sm`, where two cards share a row
   * and a two-line clamp would show a fragment. A one-column grid has room.
   */
  descriptionOnPhone?: boolean;
};

/**
 * The layout of a product card: a 3:4 photo well, a serif name, a two-line
 * description, and a row holding the price and the colour swatches.
 *
 * Shared by the shop's `ProductCard` and the admin's product grid, so the
 * admin grid shows products exactly as the shop does. Behaviour (links, cart,
 * editing) belongs to the caller; this file owns only the shape.
 */
export function ProductCardShell({
  media,
  imageRef,
  header,
  name,
  subtitle,
  description,
  price,
  swatches,
  footer,
  children,
  className = "",
  lift = true,
  descriptionOnPhone = false,
}: ProductCardShellProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.li
      variants={cardVariants}
      initial="rest"
      whileHover={lift && !reduceMotion ? "hover" : undefined}
      transition={{ type: "spring", duration: 0.3, bounce: 0 }}
      className={`group relative flex min-w-0 flex-col rounded-lg ${className}`}
    >
      {/* First in the DOM so the shadow paints behind everything else here. */}
      {lift ? (
        <motion.span
          aria-hidden="true"
          variants={reduceMotion ? cardVariants : liftVariants}
          className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-primary/15"
        />
      ) : null}

      {/* Image well. A plain div, deliberately: see the note in
          `SharedImageTransition.tsx` about why nothing here carries a
          `layoutId`.

          The well owns the aspect ratio, not the image: 3:4, the shape every
          product photo is shot at, so `object-cover` fills it without
          cropping. Every child is `absolute inset-0`, which contributes no
          height — leaving the ratio on `ProductImage` gave this div a height of
          zero and collapsed the card. */}
      <div
        ref={imageRef}
        className="relative group aspect-[3/4] overflow-hidden rounded-lg"
        style={{ boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.06)" }}
      >
        {media}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 pt-2 pb-3 sm:gap-2 sm:pt-3 sm:pb-4">
        {header}

        <h3 className="mt-0.5 font-serif text-base leading-snug [overflow-wrap:anywhere] font-semibold tracking-tight text-foreground sm:text-xl">
          {name}
        </h3>

        {subtitle}

        {/* Hidden rather than clamped on a two-up phone grid: there are about
            fourteen characters per line, so a clamp would show a fragment.
            `sm:line-clamp-2` and not `sm:block` — `line-clamp` sets `display`
            itself, and a sibling `block` would win the cascade and uncap it. */}
        <p
          className={`text-sm leading-relaxed text-pretty text-muted ${
            descriptionOnPhone ? "line-clamp-2" : "hidden sm:line-clamp-2"
          }`}
        >
          {description}
        </p>

        {/* Price and swatches share one row, and the row wraps as a whole rather than
            as words: a 254px card cannot hold "KES 14,850" and 140px of
            swatches side by side, and letting flex wrap *inside* the price
            broke the figure across lines ("KES" / "14,850" / "KES" / "16,500").
            `flex-wrap` here moves the whole swatch group to its own line
            instead, which is also the layout a 375px phone gets anyway. */}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-0 sm:gap-x-3 sm:gap-y-2 sm:pt-1.5">
          {price}
          {swatches}
        </div>

        {footer}
      </div>

      {children}
    </motion.li>
  );
}

type ProductCardPhotoProps = {
  colorId: string;
  angle: Angle;
  src: string | null;
  hex: string;
  colorName: string;
  productName: string;
  loading: "eager" | "lazy";
  fetchPriority?: "high";
  sizes: string;
  /** Always send the small stored copy rather than choosing by width. */
  thumbnail?: boolean;
  /** Drawn instead of the colour swatch when there is no photo. */
  placeholder?: ReactNode;
};

/** The card's photo, cross-faded when the colour or view changes. */
export function ProductCardPhoto({
  colorId,
  angle,
  src,
  hex,
  colorName,
  productName,
  loading,
  fetchPriority,
  sizes,
  thumbnail = false,
  placeholder,
}: ProductCardPhotoProps) {
  const reduceMotion = useReducedMotion();

  return (
    <AnimatePresence initial={false} mode="sync">
      <motion.div
        key={`${colorId}-${angle}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
        className="absolute inset-0"
      >
        {!src && placeholder ? (
          placeholder
        ) : (
          <ProductImage
            /* `fill`, not `portrait`: the well already carries the aspect
               ratio, so the layer just fills it. */
            sizing="fill"
            src={src}
            hex={hex}
            colorName={colorName}
            productName={productName}
            angle={angle}
            loading={loading}
            fetchPriority={fetchPriority}
            sizes={sizes}
            thumbnail={thumbnail}
          />
        )}
      </motion.div>
    </AnimatePresence>
  );
}
