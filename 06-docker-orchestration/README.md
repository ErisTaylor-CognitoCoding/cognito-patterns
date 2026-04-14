# Docker Orchestration

Multi-service Docker Compose configuration with health-check dependencies, cross-network communication, and production-ready patterns.

## Architecture

```
                    ┌─────────────────┐
                    │  nginx-proxy    │ ← SSL termination, reverse proxy
                    │  (external net) │
                    └────────┬────────┘
                             │
              ┌──────────────┼──────────────┐
              │              │              │
     ┌────────┴───┐  ┌──────┴─────┐  ┌────┴────────┐
     │   app      │  │  agent-mgr │  │  dashboard   │
     │  :5000     │  │  :3100     │  │  :4000       │
     └────────┬───┘  └──────┬─────┘  └────┬────────┘
              │              │              │
     ┌────────┴───┐  ┌──────┴─────┐  ┌────┴────────┐
     │  app-db    │  │  agent-db  │  │  dash-db     │
     │  PG 16     │  │  PG 17    │  │  PG 16       │
     └────────────┘  └────────────┘  └─────────────┘
```

## Key Patterns

### Health Check Dependencies
Services wait for their database to be healthy before starting. This prevents race conditions where the app tries to connect before PostgreSQL is ready.

### Cross-Network Communication
Services that need to talk to each other share a Docker network. The dashboard joins both its own network AND the app's network, so it can be reached at `http://dashboard:5000` from the app container.

### Port Mapping Strategy
Internal ports are consistent (5432 for all PostgreSQL instances), but host-mapped ports are unique (5432, 5433, 5434) to avoid conflicts. Services reference each other by container name and internal port.

### Volume Patterns
- **Named volumes** for database data (persistent across rebuilds)
- **Read-only bind mounts** for credentials (`:ro` flag)
- **Docker socket mount** for container management tools (privileged)

### Production Dockerfile
Multi-stage build that separates dependency installation, compilation, and runtime into distinct layers for optimal caching and minimal image size.
