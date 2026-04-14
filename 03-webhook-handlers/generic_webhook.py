"""
Generic Webhook Handler

Receives webhook payloads from external services (n8n, Zapier, etc.)
with optional secret-based authentication. Stores payloads by type
for dashboard consumption.
"""

import logging
from datetime import datetime
from flask import request, jsonify

logger = logging.getLogger(__name__)


def handle_webhook(config, db):
    """
    Process an incoming webhook request.

    Authentication is optional — if WEBHOOK_SECRET is configured,
    requests must include it in the X-Webhook-Secret header.
    This allows the same endpoint to work in dev (no secret)
    and production (secret required).
    """
    webhook_secret = getattr(config, 'WEBHOOK_SECRET', None)
    if webhook_secret:
        provided_secret = request.headers.get('X-Webhook-Secret')
        if not provided_secret or provided_secret != webhook_secret:
            logger.warning(f"Unauthorized webhook attempt from {request.remote_addr}")
            return jsonify({'error': 'Unauthorized'}), 401

    data = request.get_json(silent=True)
    if data is None:
        return jsonify({'error': 'Invalid JSON payload'}), 400

    result = process_webhook(data, db)
    return jsonify(result)


def process_webhook(data: dict, db) -> dict:
    """
    Route and store webhook payload by type.

    Each webhook type gets its own cache key, so consumers can
    poll for specific categories without parsing all webhooks.
    """
    webhook_type = data.get('type', 'general')

    db.set_cached_data(f'webhook_{webhook_type}', {
        'data': data,
        'received_at': datetime.now().isoformat()
    })

    logger.info(f"Processed webhook type={webhook_type}")
    return {'status': 'success', 'type': webhook_type}
