/**
 * When an owner may delete a website order.
 *
 * Mirrored in `public.admin_order_deletable` (docs/sql/admin-delete-order.review.sql),
 * which is the authority: the database re-checks under a row lock. This module
 * decides whether the Delete button is enabled and what its tooltip says.
 *
 * There is no "collected" status: a picked-up order is `delivered`.
 */

export const UNPAID_DELETE_AFTER_HOURS = 48;

/** Finished orders, which "Hide completed" drops from the list. */
export const COMPLETED_STATUSES = ["delivered", "cancelled"] as const;

type DeletableOrder = {
  status: string;
  payment_status: string | null;
  created_at: string;
};

export type DeleteEligibility = { ok: true } | { ok: false; reason: string };

export function orderDeleteEligibility(order: DeletableOrder, now: number): DeleteEligibility {
  if ((COMPLETED_STATUSES as readonly string[]).includes(order.status)) return { ok: true };

  if (order.status === "pending_payment" && order.payment_status !== "paid") {
    const placed = Date.parse(order.created_at);
    if (!Number.isFinite(placed)) return { ok: false, reason: "The order date is unreadable, so its age cannot be checked." };
    const ageHours = (now - placed) / 3_600_000;
    if (ageHours >= UNPAID_DELETE_AFTER_HOURS) return { ok: true };
    const hoursLeft = Math.max(1, Math.ceil(UNPAID_DELETE_AFTER_HOURS - ageHours));
    return {
      ok: false,
      reason: `Unpaid orders can be deleted ${UNPAID_DELETE_AFTER_HOURS} hours after they are placed. Try again in about ${hoursLeft} hour${hoursLeft === 1 ? "" : "s"}.`,
    };
  }

  return {
    ok: false,
    reason: "Only delivered, collected or cancelled orders, or unpaid orders older than 48 hours, can be deleted. Cancel or finish this order first.",
  };
}
