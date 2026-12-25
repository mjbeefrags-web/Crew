/**
 * Where an order is, in the customer's words. The stored statuses come from
 * the API (checkout writes "confirmed"; the shop moves it on):
 *
 *   confirmed / pending_payment  -> Waiting for confirmation
 *   processing                   -> Confirmed (being prepared)
 *   shipped                      -> Out for delivery
 *   delivered                    -> Delivered
 *   cancelled                    -> Cancelled
 */
const STEPS = [
  "Waiting for confirmation",
  "Confirmed",
  "Out for delivery",
  "Delivered",
] as const;

const STEP_OF: Record<string, number> = {
  pending: 0,
  pending_payment: 0,
  confirmed: 0,
  processing: 1,
  shipped: 2,
  delivered: 3,
};

/** How far along it is: 0 to 3, or null for an order that is going nowhere. */
export const orderStep = (status?: string): number | null =>
  status === "cancelled" ? null : (STEP_OF[status ?? ""] ?? 0);

export function orderStatusLabel(status?: string): string {
  if (!status) return STEPS[0];
  if (status === "cancelled") return "Cancelled";
  const step = STEP_OF[status];
  return step === undefined ? status.replace(/[_-]/g, " ") : STEPS[step]!;
}

export function OrderProgress({ status }: { status?: string }) {
  if (status === "cancelled")
    return (
      <p className="order-progress order-progress--cancelled" role="status">
        This order was cancelled. Nothing was collected for it.
      </p>
    );
  const current = STEP_OF[status ?? ""] ?? 0;
  return (
    <ol className="order-progress" aria-label="Order progress">
      {STEPS.map((step, index) => (
        <li
          key={step}
          data-state={
            index < current ? "done" : index === current ? "now" : "next"
          }
          aria-current={index === current ? "step" : undefined}
        >
          <span className="order-progress-dot" aria-hidden="true" />
          {step}
        </li>
      ))}
    </ol>
  );
}
