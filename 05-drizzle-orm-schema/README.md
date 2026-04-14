# Drizzle ORM Schema

Type-safe PostgreSQL schema using Drizzle ORM with relations, Zod validation, and multi-platform identity management.

## Patterns Demonstrated

### Type-Safe Schema Definition
Every table is defined with full TypeScript typing. Insert schemas are automatically derived using `drizzle-zod`, so runtime validation matches the database constraints exactly.

### Relation Mapping
Drizzle's `relations()` API defines how tables connect without duplicating foreign key logic. This enables type-safe eager loading — `query.conversations.findMany({ with: { messages: true } })` — without raw JOINs.

### Multi-Platform Identity
The `users` table unifies identity across Discord, web, and API consumers using optional platform-specific fields (`discordId`). This avoids separate user tables per platform while keeping the schema clean.

### AI Memory System
The `memories` table stores extracted knowledge with importance scoring and categorisation. This pattern enables retrieval-augmented generation (RAG) by querying relevant memories before generating AI responses.

## Key Design Decisions

- **UUID primary keys** on users (distributed-friendly) vs **serial IDs** on messages (simpler, ordered)
- **Cascade deletes** on conversations → messages (cleanup is automatic)
- **Optional fields** over separate tables — `discordId`, `imageUrl` are nullable columns, not JOIN tables
- **Zod schema inference** — `createInsertSchema(users).omit({...})` generates validation from the DB schema, single source of truth
