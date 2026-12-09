# Shopify integration

**Status: Not started (Phase 4).** Phase 1 supports manual business profiles only. Nothing in the UI claims a store connection; the Command Center shows "Not configured".

Planned design:

- OAuth app with **read-only scopes** by default (`read_orders`, `read_products`, `read_inventory`, `read_customers` only if needed), tokens encrypted with `CREDENTIAL_ENCRYPTION_KEY`.
- Webhooks (`orders/create`, `orders/updated`, `refunds/create`, `products/update`, `app/uninstalled`, GDPR topics) verified by HMAC, de-duplicated by `X-Shopify-Event-Id`, processed via the job queue.
- Daily reconciliation job; freshness timestamps on every metric; stale data is flagged and lowers recommendation confidence.
- Any write action requires explicit user confirmation and a separate scope.

Required to start: a Shopify Partner account, an app (client ID and secret), and a development store.
