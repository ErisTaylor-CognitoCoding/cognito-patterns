# MCP Tool Server

A Model Context Protocol (MCP) server that exposes business tools to AI assistants via JSON-RPC 2.0 over stdio.

## How It Works

1. An AI assistant (Claude) spawns this server as a subprocess
2. The assistant sends JSON-RPC requests over stdin
3. The server executes the requested tool (API call, database query, etc.)
4. Results are returned as JSON-RPC responses over stdout

## Architecture

```
AI Assistant (Claude CLI)
    |
    | stdin/stdout (JSON-RPC 2.0, newline-delimited)
    |
    v
MCP Server (this code)
    |
    | HTTP requests
    |
    v
Business API (REST endpoints)
```

## Key Patterns

- **Tool definitions** use JSON Schema for input validation — the AI assistant reads these to understand what parameters each tool accepts
- **Execution routing** uses a simple switch/case pattern — each tool maps to an async handler
- **Environment-based configuration** — the MCP server runs as a subprocess and does NOT inherit the parent's environment, so all config must be explicitly passed
- **Error boundaries** — tool execution errors are caught and returned as structured error responses, never crashing the server

## MCP Protocol Notes

- Protocol: JSON-RPC 2.0 over stdio (newline-delimited JSON)
- Lifecycle: `initialize` → `tools/list` → `tools/call` (repeated) → process exit
- The server must handle `initialize` and `notifications/initialized` before accepting tool calls
