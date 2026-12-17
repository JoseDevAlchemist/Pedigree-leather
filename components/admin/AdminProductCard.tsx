"use client";

import { AlertCircle, Check, ImageOff, Loader2, Pencil, Star } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState } from "react";

import type { AdminProduct } from "@/lib/mappers";
import type { inventoryDefaults } from "@/lib/settings-schema";
import { formatPrice } from "@/lib/format";
import { defaultColorIndex, firstPhotoAngle, hasPhoto } from "@/lib/product-photos";

import { Toggle } from "@/components/admin/Toggle";
import { useProductCardSave } from "@/components/admin/useProductCardSave";
import type { CardValues, SaveStatus } from "@/components/admin/useProductCardSave";
import { ColorSwatches } from "@/components/product/ColorSwatches";
import { DiscountBadge, PriceRow } from "@/components/product/PriceRow";
import { ProductCardPhoto, ProductCardShell } from "@/components/product/ProductCardShell";

/**
 * A product in the admin grid: the shop's card, plus what the admin needs.
 *
 * Built on the shop's `ProductCardShell`, so it looks like the storefront. The
 * name, price, discount and description are edited in place; website, POS and
 * featured are switches that save at once. Colours, photos, stock and slug stay
 * on the full edit page behind the pencil.
 */
export function AdminProductCard({
  product,
  inventory,
  eager = false,
}: {
  product: AdminProduct;
  inventory: typeof inventoryDefaults;
  /** The first row loads at once; the rest wait until scrolled near. */
  eager?: boolean;
}) {
  const { values, pending, status, save } = useProductCardSave(product);
  const [colorIndex, setColorIndex] = useState(() => defaultColorIndex(product.colors, product.angles));

  const color = product.colors[colorIndex] ?? product.colors[0];
  const angle = (color && firstPhotoAngle(color, product.angles)) ?? product.angles[0] ?? "front";
  const src = color?.images[angle] ?? null;
  /* With photos on another colour, a blank well means "this colour", not
     "this product": say so, and keep the placeholder small. */
  const otherColorHasPhoto = product.colors.some((entry) => hasPhoto(entry, product.angles));

  const lowStock = inventory.low_stock_threshold > 0 && product.totalStock <= inventory.low_stock_threshold;

  /* "Hidden" is published but switched off (the table's Website switch). The
     card's Website switch publishes and switches on together. */
  const savedPublished = product.isWebsitePublished && product.active;
  const badge = values.published
    ? "Published"
    : product.isWebsitePublished && !product.active && values.published === savedPublished
      ? "Hidden"
      : "Draft";

  const commit = <F extends keyof CardValues>(field: F, next: CardValues[F]) => {
    if (next !== values[field]) save(field, next);
  };

  return (
    <ProductCardShell
      lift={false}
      descriptionOnPhone
      className="[contain-intrinsic-size:auto_36rem] [content-visibility:auto]"
      media={
        <>
          <ProductCardPhoto
            colorId={color?.id ?? "none"}
            angle={angle}
            src={src}
            hex={color?.hex ?? "#d6cfc4"}
            colorName={color?.name ?? "No colour"}
            productName={values.name}
            loading={eager ? "eager" : "lazy"}
            sizes="(min-width: 1024px) 240px, (min-width: 640px) 50vw, 100vw"
            thumbnail
            placeholder={
              otherColorHasPhoto ? (
                <NoPhotoForColor colorName={color?.name} productName={values.name} />
              ) : (
                <NoPhoto colorName={color?.name} productName={values.name} />
              )
            }
          />

          <div className="absolute top-2 left-2 z-10 flex flex-col items-start gap-1.5 sm:top-3 sm:left-3">
            <StatusBadge label={badge} />
            {values.discountPercent > 0 ? <DiscountBadge discountPercent={values.discountPercent} /> : null}
          </div>

          <button
            type="button"
            aria-pressed={values.featured}
            aria-label={values.featured ? `Featured. Remove ${values.name} from featured` : `Add ${values.name} to featured`}
            title={values.featured ? "Featured" : "Not featured"}
            disabled={pending.has("featured")}
            onClick={() => save("featured", !values.featured)}
            className={`absolute top-2 right-2 z-10 grid size-9 cursor-pointer place-items-center rounded-full border border-border bg-card transition-colors duration-150 ease-out hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60 sm:top-3 sm:right-3 ${
              values.featured ? "text-accent" : "text-muted"
            }`}
          >
            <Star size={16} strokeWidth={2} fill={values.featured ? "currentColor" : "none"} aria-hidden="true" />
          </button>
        </>
      }
      name={
        <InlineField
          kind="text"
          value={values.name}
          label="Product name"
          disabled={pending.has("name")}
          onSave={(next) => commit("name", next.trim())}
          inputClassName="font-serif text-base font-semibold sm:text-xl"
        >
          {values.name}
        </InlineField>
      }
      subtitle={
        <p className="-mt-1 truncate font-mono text-xs text-muted" title="Product code">
          {product.barcode ?? <span className="font-sans italic">No product code</span>}
        </p>
      }
      description={
        <DescriptionField
          value={values.description}
          disabled={pending.has("description")}
          onSave={(next) => commit("description", next.trim())}
        />
      }
      price={
        <InlineField
          kind="number"
          value={String(values.basePrice)}
          label="Price in KES"
          disabled={pending.has("basePrice")}
          onSave={(next) => {
            const parsed = Number(next);
            if (next.trim() === "" || !Number.isFinite(parsed)) return;
            commit("basePrice", parsed);
          }}
          inputClassName="w-28 text-base font-semibold tabular-nums"
          buttonLabel={`Price ${formatPrice(values.basePrice)}. Edit.`}
        >
          <PriceRow
            basePrice={values.basePrice}
            discountPercent={values.discountPercent}
            basePriceUsd={product.basePriceUsd}
            stacked
          />
        </InlineField>
      }
      swatches={
        color ? (
          <ColorSwatches
            colors={product.colors}
            activeColorId={color.id}
            onSelect={(colorId) => setColorIndex(product.colors.findIndex((entry) => entry.id === colorId))}
            className="min-w-0 max-w-full"
          />
        ) : (
          <span className="text-xs text-muted">No colours</span>
        )
      }
      footer={
        <div className="mt-1 flex flex-col gap-2.5 border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <StockSummary product={product} low={lowStock} showSizes={inventory.show_size_stock} />

            <span className="inline-flex items-center gap-1 text-xs text-muted">
              Discount
              <InlineField
                kind="number"
                value={String(values.discountPercent)}
                label="Discount percentage"
                disabled={pending.has("discountPercent")}
                onSave={(next) => {
                  const parsed = Number.parseInt(next, 10);
                  if (Number.isNaN(parsed)) return;
                  commit("discountPercent", parsed);
                }}
                inputClassName="w-14 text-xs tabular-nums"
                buttonLabel={`Discount ${values.discountPercent}%. Edit.`}
              >
                <span className="font-semibold tabular-nums text-foreground">{values.discountPercent}%</span>
              </InlineField>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <SwitchField
              label="Website"
              pressed={values.published}
              disabled={pending.has("published")}
              ariaLabel={`${values.published ? "Unpublish" : "Publish"} ${values.name} on the website`}
              onClick={() => save("published", !values.published)}
            />
            <SwitchField
              label="POS"
              pressed={values.publishToPos}
              disabled={pending.has("publishToPos")}
              ariaLabel={`${values.publishToPos ? "Remove" : "Add"} ${values.name} ${values.publishToPos ? "from" : "to"} the POS`}
              onClick={() => save("publishToPos", !values.publishToPos)}
            />

            <Link
              href={`/admin/products/${product.id}/edit`}
              aria-label={`Edit ${values.name}: colours, photos, stock and slug`}
              title="Edit colours, photos, stock and slug"
              className="ml-auto inline-flex size-9 items-center justify-center rounded-lg text-muted transition-colors duration-150 ease-out hover:bg-primary/8 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Pencil size={15} strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>

          <SaveState status={status} />
        </div>
      }
    />
  );
}

function StatusBadge({ label }: { label: "Published" | "Hidden" | "Draft" }) {
  const tone =
    label === "Published"
      ? "bg-primary text-background"
      : label === "Hidden"
        ? "border border-border bg-card text-foreground"
        : "border border-dashed border-muted/60 bg-card text-muted";

  return (
    <span
      title={label === "Hidden" ? "Published, but switched off, so the shop does not show it" : undefined}
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}
    >
      {label}
    </span>
  );
}

/** Shown in the photo well when no colour of the product has a photo. */
function NoPhoto({ colorName, productName }: { colorName?: string; productName: string }) {
  return (
    <div
      role="img"
      aria-label={`No photo for ${productName}${colorName ? ` in ${colorName}` : ""}`}
      className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border bg-card text-muted"
    >
      <ImageOff size={28} strokeWidth={1.5} aria-hidden="true" />
      <span className="text-sm font-semibold text-foreground">No photo</span>
      {colorName ? <span className="text-xs">{colorName}</span> : null}
    </div>
  );
}

/** Shown when the selected colour has no photo but another colour does. */
function NoPhotoForColor({ colorName, productName }: { colorName?: string; productName: string }) {
  return (
    <div
      role="img"
      aria-label={`No photo for ${productName}${colorName ? ` in ${colorName}` : ""}`}
      className="absolute inset-0 flex items-center justify-center rounded-lg bg-card"
    >
      <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border px-3 py-1.5 text-xs text-muted">
        <ImageOff size={14} strokeWidth={1.75} aria-hidden="true" />
        No photo for this colour
      </span>
    </div>
  );
}

function SwitchField({
  label,
  pressed,
  disabled,
  ariaLabel,
  onClick,
}: {
  label: string;
  pressed: boolean;
  disabled: boolean;
  ariaLabel: string;
  onClick: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Toggle pressed={pressed} label={ariaLabel} disabled={disabled} onClick={onClick} />
      <span aria-hidden="true" className="text-xs text-muted">
        {label}
      </span>
    </span>
  );
}

/** Total stock; per-colour counts on hover, or on tap and keyboard. */
function StockSummary({ product, low, showSizes }: { product: AdminProduct; low: boolean; showSizes: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <span
      className="group/stock relative inline-flex"
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        onBlur={() => setOpen(false)}
        className="inline-flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 -ml-1 text-xs text-muted transition-colors duration-150 ease-out hover:bg-primary/8 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
      >
        Stock
        <span className={`font-semibold tabular-nums ${product.totalStock === 0 || low ? "text-destructive" : "text-foreground"}`}>
          {product.totalStock}
        </span>
        {low ? <span className="font-semibold text-destructive">{product.totalStock === 0 ? "· Out" : "· Low"}</span> : null}
      </button>

      <span
        id={panelId}
        className={`absolute bottom-full left-0 z-20 mb-1.5 w-max max-w-56 flex-col gap-0.5 rounded-md border border-border bg-card px-3 py-2 text-xs shadow-bar ${
          open ? "flex" : "hidden group-hover/stock:flex"
        }`}
      >
        {product.colors.length === 0 ? (
          <span className="text-muted">No colours yet</span>
        ) : (
          product.colors.map((colour) => {
            const sizes = showSizes ? colour.sizes?.filter((size) => size.system.toUpperCase() === "EU") : undefined;
            return (
              <span key={colour.id} className="flex flex-col">
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: colour.hex, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.15)" }}
                  />
                  <span className="text-foreground">{colour.name}</span>
                  <span className="ml-auto pl-3 font-semibold tabular-nums text-foreground">{colour.stockQuantity}</span>
                </span>
                {sizes?.length ? (
                  <span className="pl-4 text-muted">
                    EU {sizes.map((size) => `${size.label} (${size.stockQuantity})`).join(", ")}
                  </span>
                ) : null}
              </span>
            );
          })
        )}
      </span>
    </span>
  );
}

function SaveState({ status }: { status: SaveStatus }) {
  return (
    <p
      role={status.state === "error" ? "alert" : "status"}
      className={`flex min-h-5 items-start gap-1.5 text-xs ${status.state === "error" ? "text-destructive" : "text-muted"}`}
    >
      {status.state === "saving" ? (
        <>
          <Loader2 size={13} strokeWidth={2} className="mt-px shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Saving…
        </>
      ) : status.state === "saved" ? (
        <>
          <Check size={13} strokeWidth={2.25} className="mt-px shrink-0" aria-hidden="true" />
          Saved
        </>
      ) : status.state === "error" ? (
        <>
          <AlertCircle size={13} strokeWidth={2} className="mt-px shrink-0" aria-hidden="true" />
          <span>Not saved. {status.message}</span>
        </>
      ) : null}
    </p>
  );
}

/**
 * Text that becomes an input when clicked. Enter or leaving the field saves;
 * Escape cancels.
 */
function InlineField({
  kind,
  value,
  label,
  disabled,
  onSave,
  inputClassName,
  buttonLabel,
  children,
}: {
  kind: "text" | "number";
  value: string;
  label: string;
  disabled: boolean;
  onSave: (next: string) => void;
  inputClassName: string;
  /** Accessible name for the button, when its content is not plain text. */
  buttonLabel?: string;
  children: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const cancelled = useRef(false);

  if (editing) {
    return (
      <input
        autoFocus
        type={kind}
        inputMode={kind === "number" ? "numeric" : undefined}
        min={kind === "number" ? 0 : undefined}
        step={kind === "number" ? 1 : undefined}
        maxLength={kind === "text" ? 80 : undefined}
        aria-label={label}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        onBlur={() => {
          setEditing(false);
          if (cancelled.current) return;
          if (draft !== value) onSave(draft);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            event.preventDefault();
            cancelled.current = true;
            event.currentTarget.blur();
          }
        }}
        className={`max-w-full rounded-md border border-primary bg-card px-1.5 py-0.5 text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
          kind === "text" ? "w-full" : ""
        } ${inputClassName}`}
      />
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={buttonLabel ?? `${label}: ${value}. Edit.`}
      title="Click to edit"
      onClick={() => {
        cancelled.current = false;
        setDraft(value);
        setEditing(true);
      }}
      className="-mx-1 max-w-full cursor-text rounded px-1 text-left transition-colors duration-150 ease-out hover:bg-primary/8 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60 [overflow-wrap:anywhere]"
    >
      {children}
    </button>
  );
}

/** The description, edited in a small popover. Leaving it saves; Escape cancels. */
function DescriptionField({
  value,
  disabled,
  onSave,
}: {
  value: string;
  disabled: boolean;
  onSave: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const trigger = useRef<HTMLButtonElement>(null);
  const textareaId = useId();

  const close = (saveIt: boolean) => {
    setOpen(false);
    if (saveIt && draft !== value) onSave(draft);
    trigger.current?.focus();
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={value ? `Description: ${value}. Edit.` : "Add a description"}
        title="Click to edit"
        onClick={() => {
          setDraft(value);
          setOpen(true);
        }}
        /* A button lays out as one box, so the paragraph's two-line clamp
           cannot cut it: the clamp is on the span inside instead. */
        className="-mx-1 block w-[calc(100%+0.5rem)] cursor-text rounded px-1 text-left transition-colors duration-150 ease-out hover:bg-primary/8 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60"
      >
        <span className="line-clamp-2">{value || <span className="italic">Add a description</span>}</span>
      </button>

      {open ? (
        <span
          role="dialog"
          aria-label="Edit description"
          /* Anchored to the card's bottom edge, inside the card: the card
             clips anything outside it (see `content-visibility`). */
          className="absolute inset-x-1 bottom-1 z-30 flex flex-col gap-2 rounded-lg border border-border bg-card p-3 shadow-bar"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) close(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              close(false);
            } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              close(true);
            }
          }}
        >
          <label htmlFor={textareaId} className="text-xs font-semibold text-foreground">
            Description
          </label>
          <textarea
            id={textareaId}
            autoFocus
            rows={5}
            maxLength={600}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className="w-full resize-y rounded-md border border-primary bg-background px-2 py-1.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
          />
          <span className="flex items-center justify-between gap-2">
            <span className="text-[0.6875rem] text-muted tabular-nums">{draft.length}/600 · Esc to cancel</span>
            <span className="flex gap-1.5">
              <button
                type="button"
                onClick={() => close(false)}
                className="inline-flex h-8 cursor-pointer items-center rounded-md px-2.5 text-xs font-semibold text-muted hover:bg-primary/8 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => close(true)}
                className="inline-flex h-8 cursor-pointer items-center rounded-md bg-primary px-3 text-xs font-semibold text-background hover:bg-primary-deep focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              >
                Save
              </button>
            </span>
          </span>
        </span>
      ) : null}
    </>
  );
}
