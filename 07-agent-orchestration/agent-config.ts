/**
 * Agent Configuration Versioning
 *
 * Every configuration change creates an immutable revision snapshot.
 * Supports audit trails, rollback, and diffing across revisions.
 */

import { createHash, randomBytes } from "crypto";

// Fields tracked in configuration revisions
const CONFIG_REVISION_FIELDS = [
  "name",
  "role",
  "title",
  "reportsTo",
  "capabilities",
  "adapterType",
  "adapterConfig",
  "runtimeConfig",
  "budgetMonthlyCents",
  "metadata",
] as const;

type ConfigRevisionField = (typeof CONFIG_REVISION_FIELDS)[number];

interface AgentConfig {
  name: string;
  role: string;
  title: string | null;
  reportsTo: string | null;
  capabilities: string | null;
  adapterType: string;
  adapterConfig: Record<string, unknown>;
  runtimeConfig: Record<string, unknown>;
  budgetMonthlyCents: number;
  metadata: Record<string, unknown> | null;
}

interface RevisionMetadata {
  createdByAgentId?: string | null;
  createdByUserId?: string | null;
  source?: string;
  rolledBackFromRevisionId?: string | null;
}

/**
 * Build a clean configuration snapshot from an agent row.
 * Sanitizes JSONB fields to ensure consistent serialization.
 */
function buildConfigSnapshot(row: AgentConfig): AgentConfig {
  const sanitize = (obj: unknown): Record<string, unknown> => {
    if (typeof obj === "object" && obj !== null && !Array.isArray(obj)) {
      return Object.fromEntries(
        Object.entries(obj as Record<string, unknown>).filter(
          ([, v]) => v !== undefined,
        ),
      );
    }
    return {};
  };

  return {
    name: row.name,
    role: row.role,
    title: row.title,
    reportsTo: row.reportsTo,
    capabilities: row.capabilities,
    adapterType: row.adapterType,
    adapterConfig: sanitize(row.adapterConfig),
    runtimeConfig: sanitize(row.runtimeConfig),
    budgetMonthlyCents: row.budgetMonthlyCents,
    metadata: row.metadata ? sanitize(row.metadata) : null,
  };
}

/**
 * Generate a cryptographically secure API token.
 * Format: prefix + 24 random bytes as hex.
 */
function createToken(prefix: string = "tok"): string {
  return `${prefix}_${randomBytes(24).toString("hex")}`;
}

/**
 * Hash a token for storage. Only the hash is persisted —
 * the plaintext token is returned once at creation time.
 */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Record a configuration revision for an agent.
 * Called automatically whenever an agent's config is updated.
 */
async function recordRevision(
  db: any,
  agentId: string,
  companyId: string,
  snapshot: AgentConfig,
  meta: RevisionMetadata,
): Promise<string> {
  const revisionId = crypto.randomUUID();

  await db.insert("agent_config_revisions").values({
    id: revisionId,
    agentId,
    companyId,
    config: snapshot,
    createdByAgentId: meta.createdByAgentId ?? null,
    createdByUserId: meta.createdByUserId ?? null,
    source: meta.source ?? "api",
    rolledBackFromRevisionId: meta.rolledBackFromRevisionId ?? null,
  });

  return revisionId;
}

/**
 * Update an agent's configuration with automatic revision tracking.
 */
async function updateAgentConfig(
  db: any,
  agentId: string,
  companyId: string,
  updates: Partial<AgentConfig>,
  meta: RevisionMetadata,
): Promise<{ revisionId: string }> {
  // Apply the update
  await db
    .update("agents")
    .set({ ...updates, updatedAt: new Date() })
    .where({ id: agentId });

  // Fetch the updated row and snapshot it
  const updated = await db.select("agents").where({ id: agentId }).first();
  const snapshot = buildConfigSnapshot(updated);
  const revisionId = await recordRevision(db, agentId, companyId, snapshot, meta);

  return { revisionId };
}

export {
  buildConfigSnapshot,
  createToken,
  hashToken,
  recordRevision,
  updateAgentConfig,
  type AgentConfig,
  type RevisionMetadata,
};
