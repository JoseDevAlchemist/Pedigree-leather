import { AdminOrdersList } from "@/components/admin/AdminOrdersList";
import { getOrdersAdmin } from "@/lib/actions/orders-admin";
import { getCurrentAdminUser } from "@/lib/roles";

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; search?: string; page?: string; completed?: string }>;
}) {
  const params = await searchParams;
  const status = params.status || "all";
  const search = params.search || "";
  const page = parseInt(params.page || "1", 10);
  // On by default: finished orders drop out of the list unless asked for.
  const hideCompleted = params.completed !== "show";

  const [{ orders, total }, user] = await Promise.all([
    getOrdersAdmin({ status, search, page, hideCompleted }),
    getCurrentAdminUser(),
  ]);

  return (
    <AdminOrdersList
      key={`${status}-${search}-${page}-${hideCompleted}`}
      initialOrders={orders}
      initialTotal={total}
      initialStatus={status}
      initialSearch={search}
      initialPage={page}
      initialHideCompleted={hideCompleted}
      canDelete={user?.role === "owner"}
    />
  );
}