# Payments Policy (Razorpay, INR)

## Offer
INR 699 (69900 paise) one-time, 1 invitation, 180 days from confirmed capture. The price is owned by the server; the browser never sends the amount. See [../00-product/CUSTOMER-AND-OFFER.md](../00-product/CUSTOMER-AND-OFFER.md).

## Checks before taking money
- At checkout **and** at publish: reject if the primary ceremony is after the entitlement expiry (unless the product owner deliberately changes the policy).
- No duplicate active purchase for the same invitation.
- `CHECKOUT_ENABLED=false` until ready. `PAYMENT_MODE` (test or live) must match the credentials. Fake providers are blocked in production builds.

## State progression
1. Local order **reserved** (under lock, unique receipt) before calling Razorpay.
2. Provider order **created** (exact ID, amount and currency persisted). On a timeout, mark it **unknown** and reconcile before creating another.
3. The browser callback can make it **pending** only. It never grants anything by itself.
4. **Grant** only when a verified payment is **captured** with matching order, amount, mode and INR currency. One transaction, keyed by payment ID, so it is idempotent.
5. *Authorized* alone stays pending. A failed attempt never cancels another successful attempt.
6. A late event never moves *captured* back to *failed*.

## Three paths to the same settlement function
- **Checkout verify** (`POST /orders/:id/verify`): checks the signature (HMAC with the key secret) and fetches the payment status from Razorpay.
- **Webhook** (`POST /webhooks/razorpay`): raw-body HMAC with a **separate webhook secret**, stored in a unique inbox before acknowledging; duplicates acknowledged; settled later by the worker.
- **Reconciliation worker**: re-checks stale pending orders on a bounded schedule with backoff, attempt caps and a human review queue.

## Unexpected outcomes
| Situation | Handling |
|---|---|
| Customer paid then closed the tab | Webhook plus reconciliation grant it; the dashboard shows Paid |
| Gateway timed out creating the order | Hold for investigation; do not create another blindly |
| Paid but not published | Restore the review screen with a *Publish* button. Payment never auto-publishes. |
| Full refund confirmed | Revoke the linked grant, block new guest access per policy, notify the owner in the dashboard |
| Partial refund or duplicate charge | Flag for human review. Never auto-refund. |
| Uncertain status in the UI | Offer *Check status*, not another charge |

## Must be decided before live sales
Refund policy, support address, terms, GST invoicing (see [../05-launch/GOVERNANCE-AND-RISKS.md](../05-launch/GOVERNANCE-AND-RISKS.md)), and who approved the price.
