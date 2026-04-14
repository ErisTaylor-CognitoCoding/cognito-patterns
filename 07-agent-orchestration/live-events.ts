/**
 * Real-Time Event System
 *
 * Company-scoped pub/sub for live updates. Events are published
 * to a company channel and delivered to all subscribers (typically
 * WebSocket connections) for that company.
 */

import { EventEmitter } from "node:events";

interface LiveEvent {
  id: number;
  companyId: string;
  type: string;
  createdAt: string;
  payload: Record<string, unknown>;
}

type LiveEventListener = (event: LiveEvent) => void;

const emitter = new EventEmitter();
emitter.setMaxListeners(0); // No limit — one listener per WS connection

let nextEventId = 0;

/**
 * Publish an event to all subscribers of a company channel.
 * Events are fire-and-forget — no persistence, no replay.
 */
function publishLiveEvent(input: {
  companyId: string;
  type: string;
  payload?: Record<string, unknown>;
}): LiveEvent {
  nextEventId += 1;

  const event: LiveEvent = {
    id: nextEventId,
    companyId: input.companyId,
    type: input.type,
    createdAt: new Date().toISOString(),
    payload: input.payload ?? {},
  };

  emitter.emit(input.companyId, event);
  return event;
}

/**
 * Subscribe to live events for a company.
 * Returns an unsubscribe function — call it when the connection closes.
 */
function subscribeCompanyEvents(
  companyId: string,
  listener: LiveEventListener,
): () => void {
  emitter.on(companyId, listener);
  return () => emitter.off(companyId, listener);
}

export {
  publishLiveEvent,
  subscribeCompanyEvents,
  type LiveEvent,
  type LiveEventListener,
};
