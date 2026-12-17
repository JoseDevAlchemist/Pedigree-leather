import { notFound } from "next/navigation";
import { AdminOrderDetail } from "@/components/admin/AdminOrderDetail";
import { getOrderAdmin } from "@/lib/actions/orders-admin";
import { getCurrentAdminUser } from "@/lib/roles";

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [order, user] = await Promise.all([getOrderAdmin(id).catch(() => null), getCurrentAdminUser()]);
  if (!order) notFound();

  return <AdminOrderDetail order={order} canDelete={user?.role === "owner"} />;
}