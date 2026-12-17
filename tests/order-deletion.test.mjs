import assert from "node:assert/strict";
import test from "node:test";

const { orderDeleteEligibility } = await import("../lib/order-deletion.ts");

const now = Date.parse("2026-12-18T12:00:00Z");
const hoursAgo = (hours) => new Date(now - hours * 3_600_000).toISOString();
const order = (status, payment_status, ageHours) => ({ status, payment_status, created_at: hoursAgo(ageHours) });

test("delivered (including collected pickups) and cancelled orders can be deleted at any age", () => {
  assert.equal(orderDeleteEligibility(order("delivered", "paid", 1), now).ok, true);
  assert.equal(orderDeleteEligibility(order("cancelled", "paid", 0), now).ok, true);
  assert.equal(orderDeleteEligibility(order("cancelled", "pending", 0), now).ok, true);
});

test("unpaid orders become deletable at 48 hours, not before", () => {
  assert.equal(orderDeleteEligibility(order("pending_payment", "pending", 48), now).ok, true);
  assert.equal(orderDeleteEligibility(order("pending_payment", "failed", 200), now).ok, true);
  const young = orderDeleteEligibility(order("pending_payment", "pending", 47.5), now);
  assert.equal(young.ok, false);
  assert.match(young.reason, /about 1 hour\./);
  assert.match(orderDeleteEligibility(order("pending_payment", "pending", 10), now).reason, /about 38 hours/);
});

test("an order marked paid is never treated as unpaid, whatever its status says", () => {
  assert.equal(orderDeleteEligibility(order("pending_payment", "paid", 500), now).ok, false);
});

test("paid orders still in progress cannot be deleted", () => {
  for (const status of ["paid", "preparing", "ready_for_delivery", "out_for_delivery"]) {
    const result = orderDeleteEligibility(order(status, "paid", 1000), now);
    assert.equal(result.ok, false, status);
    assert.match(result.reason, /Cancel or finish this order first/);
  }
});

test("an unreadable order date blocks deletion of an unpaid order", () => {
  const result = orderDeleteEligibility({ status: "pending_payment", payment_status: "pending", created_at: "nope" }, now);
  assert.equal(result.ok, false);
});
