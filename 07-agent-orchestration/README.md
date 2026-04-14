# Agent Orchestration

Patterns for managing autonomous AI agents: configuration versioning, real-time event pub/sub, and process-isolated worker management with crash recovery.

## Components

### 1. Agent Config Versioning (`agent-config.ts`)
Every change to an agent's configuration creates a revision snapshot. This provides:
- **Audit trail** — who changed what and when
- **Rollback** — restore any previous configuration
- **Diff support** — compare configurations across revisions

### 2. Live Event System (`live-events.ts`)
Company-scoped pub/sub for real-time updates:
- Events are published to a company channel
- WebSocket connections subscribe to their company's channel
- Unsubscribe is handled via closure return (no cleanup bookkeeping)

### 3. Worker Process Manager (`worker-manager.ts`)
Each plugin/agent gets its own child process for fault isolation:
- JSON-RPC 2.0 communication over stdin/stdout
- Crash recovery with exponential backoff (1s → 5min ceiling)
- Graceful shutdown: drain → SIGTERM → SIGKILL
- Crash window tracking to detect persistent failures

## Why Process Isolation?

A misbehaving agent/plugin can:
- Consume unbounded memory
- Enter infinite loops
- Crash with unhandled exceptions

Process isolation means one agent's failure doesn't affect the host or other agents. The worker manager detects the crash, logs it, and restarts with backoff.
