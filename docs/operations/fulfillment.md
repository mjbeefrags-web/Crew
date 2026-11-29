# Order fulfilment hand-off

Confirmed orders are rendered by the receipt machine
(`src/components/ReceiptMachine.tsx`) and optionally forwarded to a
post-office / fulfilment API through `src/lib/fulfillment.ts`.

## Configuration

```bash
# .env / .env.production
VITE_FULFILLMENT_ENDPOINT=https://your-proxy.example.com/api/orders
```

When this is empty, the adapter is a no-op and the receipt says
`LOCAL PREVIEW / NO DISPATCH`. Nothing is sent.

**Never put a post-office API key in a `VITE_*` variable.** Those values are
embedded in the browser bundle. The endpoint must be a server-side proxy that
holds the credential and forwards the payload.

## Payload

```json
{
  "orderId": "...",
  "email": "...",
  "createdAt": "...",
  "currency": "USD",
  "total": 8800,
  "paymentMethod": "mock-card",
  "items": [
    { "productId": "...", "sku": "...", "size": "M", "color": "Black", "quantity": 1 }
  ]
}
```

Amounts are integer minor units (cents).

## Behaviour

- Called once per order when the confirmation page loads.
- Deduplicated in `localStorage` under `crewww-fulfillment-sent`.
- Failures are non-blocking: the receipt shows `FULFILLMENT RETRY REQUIRED`
  and the customer can still view their order.
- Statuses: `not_configured`, `sending`, `sent`, `failed`.

## When the real API arrives

1. Implement a server-side proxy in the FastAPI backend with the credential in
   Railway environment variables.
2. Set `VITE_FULFILLMENT_ENDPOINT` to that proxy URL.
3. Move the hand-off into the backend order-confirmation flow so it also runs
   for orders created outside the browser.
4. Add retry with backoff and a dead-letter record for failed dispatches.
5. Replace the mock payment adapter only when the payment provider is ready.
