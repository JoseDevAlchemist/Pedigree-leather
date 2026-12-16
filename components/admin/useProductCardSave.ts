"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { getProductAction, updateFieldAction, updateProductAction } from "@/lib/actions/products";
import type { AdminProduct, EditableAdminProduct } from "@/lib/mappers";
import { productEditPayload } from "@/lib/product-edit";
import type { InlineProductEdit } from "@/lib/product-edit";
import { firstError, productEditSchema } from "@/lib/validation";

import { useToast } from "@/components/admin/Toast";

/** The values a grid card can change, as the card shows them. */
export type CardValues = {
  name: string;
  basePrice: number;
  discountPercent: number;
  description: string;
  featured: boolean;
  /** On the shop: published to the website and active. */
  published: boolean;
  publishToPos: boolean;
};

export type CardField = keyof CardValues;

export type SaveStatus =
  | { state: "idle" }
  | { state: "saving" }
  | { state: "saved" }
  | { state: "error"; message: string };

type ActionReply = { ok: true; warning?: string } | { ok: false; error: string };

export function cardValues(product: AdminProduct): CardValues {
  return {
    name: product.name,
    basePrice: product.basePrice,
    discountPercent: product.discountPercent,
    description: product.description,
    featured: product.featured,
    published: product.isWebsitePublished && product.active,
    publishToPos: product.publishToPos,
  };
}

/** A card field as the product form's fields. */
function toFormEdit(product: AdminProduct, field: CardField, value: CardValues[CardField]): InlineProductEdit {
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
      /* Publishing turns the product on as well, or it would stay hidden.
         Unpublishing makes it a draft and leaves `active` as it was. */
      return value
        ? { isWebsitePublished: true, active: true }
        : { isWebsitePublished: false, active: product.active };
    default:
      return {};
  }
}

/**
 * Saves for one product card in the admin grid.
 *
 * Discount and featured use `updateFieldAction`, as the table does. Everything
 * else uses `updateProductAction` with the product form's own payload and
 * schema, read fresh from the database first so the stale-edit check compares
 * against what is saved now.
 *
 * The new value shows at once. A save that fails puts the old value back and
 * says why; one that succeeds re-reads the list. A card's saves run one after
 * another, because two full edits at once would each carry the snapshot from
 * before the other.
 */
export function useProductCardSave(product: AdminProduct) {
  const router = useRouter();
  const toast = useToast();
  const [, startTransition] = useTransition();

  const [overrides, setOverrides] = useState<Partial<CardValues>>({});
  const [pending, setPending] = useState<ReadonlySet<CardField>>(new Set());
  const [status, setStatus] = useState<SaveStatus>({ state: "idle" });

  /* Fresh server data replaces the optimistic values, except for fields
     still saving. Adjusted during render rather than in an effect. */
  const [seen, setSeen] = useState(product);
  if (seen !== product) {
    setSeen(product);
    setOverrides((current) =>
      Object.fromEntries(Object.entries(current).filter(([field]) => pending.has(field as CardField))),
    );
  }

  const queue = useRef<Promise<void>>(Promise.resolve());
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(0);

  useEffect(() => () => {
    if (savedTimer.current) clearTimeout(savedTimer.current);
  }, []);

  const refresh = () => startTransition(() => router.refresh());

  const run = async (field: CardField, value: CardValues[CardField]): Promise<ActionReply> => {
    if (field === "discountPercent") return updateFieldAction(product.id, "discount_percent", value);
    if (field === "featured") return updateFieldAction(product.id, "featured", value);

    const read = await getProductAction(product.id);
    if (!read.ok) return read;
    if (!read.data) return { ok: false, error: "This product no longer exists." };

    const current = read.data as EditableAdminProduct;
    const parsed = productEditSchema.safeParse(productEditPayload(current, toFormEdit(current, field, value)));
    if (!parsed.success) return { ok: false, error: firstError(parsed.error).message };

    return updateProductAction(product.id, parsed.data);
  };

  const save = (field: CardField, value: CardValues[CardField]) => {
    if (savedTimer.current) clearTimeout(savedTimer.current);
    setOverrides((current) => ({ ...current, [field]: value }));
    setPending((current) => new Set(current).add(field));
    setStatus({ state: "saving" });
    inFlight.current += 1;

    const rollback = () =>
      setOverrides((current) => {
        /* Only undo this save's value, not a newer edit of the same field. */
        if (current[field] !== value) return current;
        const next = { ...current };
        delete next[field];
        return next;
      });

    const settle = () => {
      inFlight.current -= 1;
      setPending((current) => {
        const next = new Set(current);
        next.delete(field);
        return next;
      });
    };

    queue.current = queue.current.then(async () => {
      let result: ActionReply;
      try {
        result = await run(field, value);
      } catch (error) {
        /* No answer: the change may or may not have committed. Show what the
           database holds. */
        console.error("[admin/products] grid save gave no response:", error);
        settle();
        rollback();
        setStatus({ state: "error", message: "Could not confirm that change. The saved value has been reloaded." });
        refresh();
        return;
      }

      settle();

      if (!result.ok) {
        rollback();
        setStatus({ state: "error", message: result.error });
        return;
      }

      if (result.warning) toast.info("Shop update delayed", result.warning);
      refresh();

      if (inFlight.current === 0) {
        setStatus({ state: "saved" });
        savedTimer.current = setTimeout(() => setStatus({ state: "idle" }), 2000);
      }
    });
  };

  const values: CardValues = { ...cardValues(product), ...overrides };

  return { values, pending, status, save };
}
