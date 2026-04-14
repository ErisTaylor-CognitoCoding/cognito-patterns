#!/usr/bin/env node
/**
 * MCP Tool Server
 *
 * Standalone MCP stdio server that exposes business tools via HTTP API calls.
 * Spawned by an AI assistant (Claude CLI) as a subprocess.
 *
 * Protocol: JSON-RPC 2.0 over stdio (newline-delimited JSON)
 */

import * as readline from 'readline';

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:5000/api';
const API_KEY = process.env.API_KEY || '';

const headers: Record<string, string> = {
  'Content-Type': 'application/json',
  ...(API_KEY ? { 'X-API-Key': API_KEY } : {}),
};

// ============ TOOL DEFINITIONS ============

const TOOLS = [
  {
    name: 'api_request',
    description: 'Make an authenticated API call to the business platform.',
    inputSchema: {
      type: 'object',
      properties: {
        method: {
          type: 'string',
          enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
          description: 'HTTP method',
        },
        path: {
          type: 'string',
          description: 'API path (e.g. /accounts, /invoices)',
        },
        body: {
          type: 'object',
          description: 'Request body for POST/PUT/PATCH',
        },
        query: {
          type: 'object',
          description: 'Query parameters as key-value pairs',
        },
      },
      required: ['method', 'path'],
    },
  },
  {
    name: 'search_contacts',
    description: 'Search the CRM for contacts matching a query.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search term' },
        limit: { type: 'number', description: 'Max results (default 10)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'create_task',
    description: 'Create a new task in the project management system.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        assignee: { type: 'string' },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'critical'] },
      },
      required: ['title'],
    },
  },
];

// ============ TOOL EXECUTION ============

async function executeTool(name: string, args: Record<string, unknown>): Promise<string> {
  switch (name) {
    case 'api_request': {
      const { method, path, body, query } = args as {
        method: string;
        path: string;
        body?: object;
        query?: Record<string, string>;
      };

      let url = `${API_BASE_URL}${path}`;
      if (query) {
        url += `?${new URLSearchParams(query).toString()}`;
      }

      const res = await fetch(url, {
        method,
        headers,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });

      const text = await res.text();
      if (!res.ok) {
        return JSON.stringify({
          error: `API returned ${res.status}`,
          body: text.slice(0, 500),
        });
      }
      return text;
    }

    case 'search_contacts': {
      const { query, limit } = args as { query: string; limit?: number };
      const params = new URLSearchParams({
        q: query,
        limit: String(limit || 10),
      });

      const res = await fetch(`${API_BASE_URL}/contacts/search?${params}`, { headers });
      return await res.text();
    }

    case 'create_task': {
      const res = await fetch(`${API_BASE_URL}/tasks`, {
        method: 'POST',
        headers,
        body: JSON.stringify(args),
      });
      return await res.text();
    }

    default:
      return JSON.stringify({ error: `Unknown tool: ${name}` });
  }
}

// ============ JSON-RPC 2.0 PROTOCOL ============

function send(msg: object) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function handleMessage(msg: { id?: number; method: string; params?: Record<string, unknown> }) {
  const { id, method, params } = msg;

  switch (method) {
    case 'initialize':
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'business-tools', version: '1.0.0' },
          capabilities: { tools: {} },
        },
      });
      break;

    case 'notifications/initialized':
      // Acknowledgement — no response needed
      break;

    case 'tools/list':
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      break;

    case 'tools/call': {
      const toolName = (params as any)?.name;
      const toolArgs = (params as any)?.arguments || {};

      executeTool(toolName, toolArgs)
        .then((result) => {
          send({
            jsonrpc: '2.0',
            id,
            result: { content: [{ type: 'text', text: result }] },
          });
        })
        .catch((err) => {
          send({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: `Error: ${err.message}` }],
              isError: true,
            },
          });
        });
      break;
    }

    default:
      if (id) {
        send({
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        });
      }
  }
}

// ============ STDIO TRANSPORT ============

const rl = readline.createInterface({ input: process.stdin, terminal: false });

rl.on('line', (line) => {
  try {
    const msg = JSON.parse(line);
    handleMessage(msg);
  } catch {
    // Ignore malformed input — don't crash the server
  }
});

process.stderr.write('MCP server ready\n');
