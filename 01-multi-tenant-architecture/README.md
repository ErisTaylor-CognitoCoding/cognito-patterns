# Multi-Tenant Architecture

Subdomain-based tenant resolution system that routes requests to the correct data partition using row-level filtering.

## How It Works

1. Every incoming HTTP request is inspected for its hostname
2. The `TenantManager` resolves the hostname to a `Tenant` object
3. The tenant ID is injected into the request context (`g.tenant`)
4. All database queries filter by `tenant_id` for data isolation

## Design Decisions

- **Row-level filtering** over schema-per-tenant — simpler ops, easier migrations, lower resource usage
- **Security-first ordering** — demo tenant detection runs before production matching to prevent subdomain spoofing
- **Dataclass model** — immutable tenant objects with typed fields, no ORM overhead for config data
- **Dynamic tenant creation** — unknown demo subdomains get auto-provisioned with sensible defaults

## Key Pattern

The priority chain in `get_tenant_from_host()` is critical:

1. Demo subdomains (security-sensitive, checked first)
2. Exact hostname matches (production tenants)
3. Development environment fallback

This ordering prevents a crafted hostname like `demo.production.app` from accidentally matching a production tenant.
