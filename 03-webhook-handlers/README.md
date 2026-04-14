# Webhook Handlers

Production webhook patterns with secret-based authentication, multi-tenant routing, and idempotent response handling.

## Patterns Included

### 1. Generic Webhook (`generic_webhook.py`)
- Secret-based authentication via `X-Webhook-Secret` header
- Graceful degradation when secret not configured (dev environments)
- JSON payload validation
- Typed webhook processing by category

### 2. SMS Webhook (`sms_webhook.py`)
- Twilio-compatible inbound SMS handler
- Multi-table contact lookup with fallback chain (leads → contacts)
- Phone number normalization (with/without country code prefix)
- Tenant-scoped message storage
- Idempotent XML response (Twilio requires TwiML regardless of processing result)

## Key Design Decisions

- **Webhooks always return 200** — external services retry on non-200, which can cause duplicate processing. Log errors internally but acknowledge receipt.
- **Tenant lookup is defensive** — if we can't determine the tenant from the sender, we fall back to a default rather than rejecting the webhook.
- **Phone normalization** — phone numbers arrive in various formats (`+44...`, `44...`, `07...`). The lookup handles common variants.
