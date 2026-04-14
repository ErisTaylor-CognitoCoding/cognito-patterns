# Cognito Patterns

Production code patterns from **Cognito Coding** — a UK-based software studio specialising in AI-powered business tools, multi-tenant SaaS platforms, and autonomous agent systems.

These are curated snippets from our production stack, demonstrating the architecture and engineering quality behind our client work.

## What's Inside

| Pattern | Stack | Description |
|---------|-------|-------------|
| [Multi-Tenant Architecture](01-multi-tenant-architecture/) | Python, Flask | Subdomain-based tenant resolution with row-level data isolation |
| [OAuth 2.0 Flow](02-oauth-flow/) | Python, Flask | Complete Google OAuth implementation with CSRF protection and token refresh |
| [Webhook Handlers](03-webhook-handlers/) | Python, Flask | Production webhook patterns with authentication and multi-tenant routing |
| [MCP Tool Server](04-mcp-tool-server/) | TypeScript, Node.js | Model Context Protocol server exposing tools via JSON-RPC 2.0 over stdio |
| [Drizzle ORM Schema](05-drizzle-orm-schema/) | TypeScript, Drizzle, PostgreSQL | Type-safe schema with relations, Zod validation, and multi-platform identity |
| [Docker Orchestration](06-docker-orchestration/) | Docker Compose, PostgreSQL | Multi-service orchestration with health checks, cross-network communication |
| [Agent Orchestration](07-agent-orchestration/) | TypeScript, Node.js | AI agent management with config versioning, event pub/sub, and process isolation |
| [API Integration Patterns](08-api-integration-patterns/) | Python | Clean REST API client patterns with error handling and graceful degradation |

## Our Stack

- **Backend**: Python (Flask), TypeScript (Node.js, Express)
- **Database**: PostgreSQL with Drizzle ORM and SQLAlchemy
- **Infrastructure**: Docker, Nginx, Pi-hole DNS, Let's Encrypt SSL
- **AI**: Claude API (Anthropic), MCP protocol, autonomous agent orchestration
- **Frontend**: HTMX, Tailwind CSS, server-rendered templates

## About Cognito Coding

We build AI-powered internal tools and SaaS platforms for businesses. Our focus areas:

- **AI Agent Systems** — autonomous agents that handle business operations (social media, CRM, finance)
- **Multi-Tenant SaaS** — white-label platforms with tenant isolation and custom branding
- **API Integrations** — connecting business tools (Stripe, Google, Discord, social media APIs)
- **Infrastructure** — self-hosted, Docker-based deployments with full observability

Website: [cognitocoding.com](https://cognitocoding.com)
