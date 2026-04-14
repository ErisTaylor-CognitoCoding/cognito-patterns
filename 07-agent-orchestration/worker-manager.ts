/**
 * Worker Process Manager
 *
 * Spawns and manages isolated child processes for plugins/agents.
 * Communication via JSON-RPC 2.0 over stdio. Includes crash recovery
 * with exponential backoff and graceful shutdown handling.
 */

// ============ CONFIGURATION ============

const DEFAULT_RPC_TIMEOUT_MS = 30_000;
const MAX_RPC_TIMEOUT_MS = 5 * 60 * 1_000;
const INITIALIZE_TIMEOUT_MS = 15_000;
const SHUTDOWN_DRAIN_MS = 10_000;
const SIGTERM_GRACE_MS = 5_000;

const MIN_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 5 * 60 * 1_000;
const BACKOFF_MULTIPLIER = 2;
const MAX_CONSECUTIVE_CRASHES = 10;
const CRASH_WINDOW_MS = 10 * 60 * 1_000;

// ============ TYPES ============

interface WorkerState {
  pluginId: string;
  process: any; // ChildProcess
  status: "starting" | "ready" | "stopping" | "stopped" | "crashed";
  consecutiveCrashes: number;
  crashTimestamps: number[];
  currentBackoffMs: number;
  pendingRpcCalls: Map<string | number, PendingCall>;
}

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface RpcRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: string;
  params?: Record<string, unknown>;
}

// ============ BACKOFF LOGIC ============

/**
 * Calculate the next backoff delay using exponential backoff with ceiling.
 * Doubles on each crash, capped at MAX_BACKOFF_MS.
 */
function nextBackoff(current: number): number {
  return Math.min(current * BACKOFF_MULTIPLIER, MAX_BACKOFF_MS);
}

/**
 * Check if a worker has exceeded the crash threshold within the
 * tracking window. Used to decide whether to give up restarting.
 */
function shouldAbandon(state: WorkerState): boolean {
  const now = Date.now();
  // Only count crashes within the window
  const recentCrashes = state.crashTimestamps.filter(
    (t) => now - t < CRASH_WINDOW_MS,
  );
  return recentCrashes.length >= MAX_CONSECUTIVE_CRASHES;
}

// ============ LIFECYCLE ============

/**
 * Handle a worker process exit. Determines whether to restart
 * (with backoff) or abandon the worker.
 */
function handleWorkerExit(
  state: WorkerState,
  code: number | null,
  signal: string | null,
  restart: (state: WorkerState) => void,
  log: (msg: string) => void,
): void {
  const exitReason = signal ? `signal ${signal}` : `code ${code}`;

  if (state.status === "stopping") {
    state.status = "stopped";
    log(`Worker ${state.pluginId} stopped gracefully (${exitReason})`);
    return;
  }

  state.status = "crashed";
  state.consecutiveCrashes += 1;
  state.crashTimestamps.push(Date.now());

  // Reject all pending RPC calls
  for (const [id, pending] of state.pendingRpcCalls) {
    clearTimeout(pending.timer);
    pending.reject(new Error(`Worker crashed (${exitReason})`));
  }
  state.pendingRpcCalls.clear();

  if (shouldAbandon(state)) {
    log(
      `Worker ${state.pluginId} abandoned after ${MAX_CONSECUTIVE_CRASHES} crashes in ${CRASH_WINDOW_MS / 1000}s`,
    );
    return;
  }

  state.currentBackoffMs = nextBackoff(state.currentBackoffMs);
  log(
    `Worker ${state.pluginId} crashed (${exitReason}), restarting in ${state.currentBackoffMs}ms`,
  );

  setTimeout(() => restart(state), state.currentBackoffMs);
}

/**
 * Gracefully stop a worker process.
 * Sequence: drain pending calls → SIGTERM → wait → SIGKILL
 */
async function stopWorker(
  state: WorkerState,
  log: (msg: string) => void,
): Promise<void> {
  if (state.status === "stopped" || state.status === "crashed") {
    return;
  }

  state.status = "stopping";
  log(`Stopping worker ${state.pluginId}`);

  // Wait for in-flight RPC calls to complete
  if (state.pendingRpcCalls.size > 0) {
    log(`Draining ${state.pendingRpcCalls.size} pending calls (${SHUTDOWN_DRAIN_MS}ms)`);
    await new Promise((resolve) => setTimeout(resolve, SHUTDOWN_DRAIN_MS));
  }

  // Send SIGTERM
  state.process.kill("SIGTERM");

  // Wait for graceful exit, then force kill
  await new Promise<void>((resolve) => {
    const forceKillTimer = setTimeout(() => {
      if (state.status !== "stopped") {
        log(`Force killing worker ${state.pluginId}`);
        state.process.kill("SIGKILL");
      }
      resolve();
    }, SIGTERM_GRACE_MS);

    state.process.once("exit", () => {
      clearTimeout(forceKillTimer);
      state.status = "stopped";
      resolve();
    });
  });
}

/**
 * Send a JSON-RPC 2.0 request to a worker process.
 * Returns a promise that resolves with the response or rejects on timeout.
 */
function sendRpc(
  state: WorkerState,
  method: string,
  params?: Record<string, unknown>,
  timeoutMs: number = DEFAULT_RPC_TIMEOUT_MS,
): Promise<unknown> {
  const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const request: RpcRequest = {
    jsonrpc: "2.0",
    id,
    method,
    ...(params ? { params } : {}),
  };

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      state.pendingRpcCalls.delete(id);
      reject(new Error(`RPC timeout: ${method} (${timeoutMs}ms)`));
    }, Math.min(timeoutMs, MAX_RPC_TIMEOUT_MS));

    state.pendingRpcCalls.set(id, { resolve, reject, timer });
    state.process.stdin.write(JSON.stringify(request) + "\n");
  });
}

export {
  handleWorkerExit,
  stopWorker,
  sendRpc,
  nextBackoff,
  shouldAbandon,
  type WorkerState,
  type PendingCall,
  MIN_BACKOFF_MS,
  MAX_BACKOFF_MS,
  MAX_CONSECUTIVE_CRASHES,
};
