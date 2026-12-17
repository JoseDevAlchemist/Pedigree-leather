"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useId, useState, useSyncExternalStore } from "react";

import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { useToast } from "@/components/admin/Toast";
import { orderDeleteEligibility } from "@/lib/order-deletion";

type DeletableOrder = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string | null;
  created_at: string;
};

/* The 48-hour rule depends on the clock. The server snapshot is null, so the
   first render never compares two clocks during hydration. */
function subscribeMinute(callback: () => void) {
  const timer = window.setInterval(callback, 60_000);
  return () => window.clearInterval(timer);
}
const minuteNow = () => Math.floor(Date.now() / 60_000) * 60_000;
const noClock = () => null;

/**
 * Owner-only Delete for one order, with a confirmation that names it.
 *
 * An order that cannot be deleted keeps a focusable button marked
 * `aria-disabled`, so keyboard and screen-reader users can still reach the
 * reason, which a native `disabled` button would hide from them.
 */
export function DeleteOrderButton({
  order,
  variant,
  onDeleted,
}: {
  order: DeletableOrder;
  variant: "row" | "panel";
  onDeleted: () => void;
}) {
  const toast = useToast();
  const now = useSyncExternalStore(subscribeMinute, minuteNow, noClock);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const reasonId = useId();

  const eligibility = now === null ? null : orderDeleteEligibility(order, now);
  const blocked = eligibility === null || !eligibility.ok;
  const reason = eligibility && !eligibility.ok ? eligibility.reason : undefined;

  const confirm = async () => {
    setPending(true);
    try {
      const response = await fetch(`/api/admin/orders/${order.id}`, { method: "DELETE", cache: "no-store" });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof body === "object" && body !== null && "error" in body && typeof body.error === "string"
            ? body.error
            : "The order was not deleted. Try again.";
        toast.error("Order not deleted", message);
        return;
      }
      setOpen(false);
      toast.success(`Order #${order.order_number} deleted`);
      onDeleted();
    } catch {
      toast.error("Order not deleted", "Check your connection and try again.");
    } finally {
      setPending(false);
    }
  };

  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-disabled:cursor-not-allowed aria-disabled:opacity-50";
  const look =
    variant === "row"
      ? "min-h-11 px-3 py-1.5 text-muted hover:bg-rose-50 hover:text-rose-600 aria-disabled:hover:bg-transparent aria-disabled:hover:text-muted"
      : "w-full rounded-lg border border-rose-300 px-4 py-2 text-rose-600 hover:bg-rose-50 aria-disabled:hover:bg-transparent";

  return (
    <>
      <button
        type="button"
        aria-disabled={blocked || pending}
        aria-describedby={reason ? reasonId : undefined}
        aria-label={variant === "row" ? `Delete order #${order.order_number}` : undefined}
        title={reason ?? (blocked ? undefined : `Delete order #${order.order_number}`)}
        onClick={() => {
          if (!blocked && !pending) setOpen(true);
        }}
        className={`${base} ${look}`}
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <Trash2 className="size-4" aria-hidden="true" />
        )}
        {variant === "panel" ? "Delete order" : null}
      </button>
      {reason ? (
        <span id={reasonId} className="sr-only">
          {reason}
        </span>
      ) : null}

      <ConfirmDialog
        open={open}
        onClose={() => {
          if (!pending) setOpen(false);
        }}
        onConfirm={confirm}
        title={`Delete order #${order.order_number}?`}
        description="The order, its items and its status history are removed from the website admin. An audit record of the amounts is kept for the owner."
        subject={`Order #${order.order_number}`}
        confirmLabel="Delete order"
        cancelLabel="Keep order"
        isPending={pending}
      />
    </>
  );
}
