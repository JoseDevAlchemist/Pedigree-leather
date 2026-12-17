import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentAdminUser } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "no-store" };

function reply(status: number, error?: string) {
  return NextResponse.json(error ? { error } : { ok: true }, { status, headers });
}

/**
 * Deletes a finished or abandoned order (owner only).
 *
 * The RPC runs with the owner's own session, not the service role, so the
 * database checks the owner and the order's status again under a row lock.
 */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentAdminUser();
  if (!user) return reply(401, "Sign in again to delete orders.");
  if (user.role !== "owner") return reply(403, "Only the owner can delete orders.");

  const parsed = z.string().uuid().safeParse((await params).id);
  if (!parsed.success) return reply(400, "That order id is not valid.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_delete_order", { order_id: parsed.data });

  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") {
      return reply(503, "Order deletion is not installed yet. Apply docs/sql/admin-delete-order.review.sql first.");
    }
    if (error.message.includes("admin_delete_owner_required")) return reply(403, "Only the owner can delete orders.");
    if (error.message.includes("admin_delete_order_not_found")) return reply(404, "This order no longer exists.");
    if (error.message.includes("admin_delete_order_active")) {
      return reply(409, "This order is still active. Only delivered, collected or cancelled orders, or unpaid orders older than 48 hours, can be deleted.");
    }
    if (error.message.includes("admin_delete_reserved_stock")) {
      return reply(409, "This unpaid order still holds reserved stock. Cancel it first so the stock is released, then delete it.");
    }
    console.error("[DELETE /api/admin/orders/:id] Deletion failed:", error.code);
    return reply(500, "The order was not deleted. Try again.");
  }

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${parsed.data}`);
  return reply(200);
}
