# OAuth 2.0 Flow

Complete Google OAuth 2.0 implementation with CSRF protection, token refresh, and multi-tenant token storage.

## How It Works

1. User clicks "Connect Google Calendar" — redirected to Google's consent screen
2. Google redirects back with an authorization code and state parameter
3. Server validates the state parameter (CSRF protection), exchanges code for tokens
4. Tokens are stored per-tenant using an upsert pattern (new connection or refresh)
5. Refresh tokens are preserved across re-authorizations using `COALESCE`

## Security Patterns

- **State parameter**: Cryptographically random (`secrets.token_urlsafe(32)`), validated on callback
- **Session cleanup**: State removed from session after use, regardless of success/failure
- **Protocol-aware redirects**: Automatically upgrades to HTTPS in production environments
- **Tenant-scoped storage**: Tokens isolated per tenant, preventing cross-tenant access

## Key Design Decision

The `ON CONFLICT ... DO UPDATE` with `COALESCE(EXCLUDED.refresh_token, existing.refresh_token)` pattern is important — Google only sends a refresh token on the first authorization. If the user re-authorizes, we keep the existing refresh token instead of overwriting it with NULL.
