"""
SMS Webhook Handler (Twilio-compatible)

Handles inbound SMS messages with multi-tenant contact resolution.
Performs a fallback lookup chain across multiple contact tables to
determine the correct tenant context for message storage.
"""

import logging
from flask import request

logger = logging.getLogger(__name__)

# Twilio expects TwiML responses — always return valid XML
EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>'


def handle_sms_webhook(db, default_tenant_id: str = 'default'):
    """
    Process an inbound SMS from Twilio.

    Twilio sends form-encoded data with From, To, Body, and MessageSid.
    We resolve the sender to a tenant, store the message, and return
    empty TwiML (Twilio retries on non-200 or invalid TwiML).
    """
    if request.method == 'GET':
        return '{"status": "SMS webhook active"}', 200

    try:
        from_number = request.form.get('From', '') or request.values.get('From', '')
        to_number = request.form.get('To', '') or request.values.get('To', '')
        message_body = request.form.get('Body', '') or request.values.get('Body', '')
        message_sid = request.form.get('MessageSid', '') or request.values.get('MessageSid', '')

        if not from_number or not message_body:
            return EMPTY_TWIML, 200

        tenant_id, lead_id = resolve_sender(db, from_number, default_tenant_id)

        store_message(db, tenant_id, lead_id, from_number, to_number, message_body, message_sid)

        return EMPTY_TWIML, 200

    except Exception as e:
        logger.error(f"[SMS WEBHOOK] Error: {e}")
        # Always return valid TwiML — Twilio retries on errors
        return EMPTY_TWIML, 200


def resolve_sender(db, phone: str, default_tenant_id: str) -> tuple:
    """
    Resolve a phone number to a tenant and lead ID.

    Lookup chain:
    1. leads table (primary CRM contacts)
    2. contacts table (secondary contacts)
    3. Fall back to default tenant if no match

    Phone numbers are checked with and without the '+' prefix
    to handle format inconsistencies from carriers.
    """
    conn = db.get_connection()
    cursor = conn.cursor()

    # Check leads table first (primary contacts)
    cursor.execute('''
        SELECT id, tenant_id FROM leads
        WHERE phone = %s OR phone = %s
        LIMIT 1
    ''', (phone, phone.lstrip('+')))

    result = cursor.fetchone()
    if result:
        conn.close()
        return result[1], result[0]

    # Fallback: check secondary contacts table
    cursor.execute('''
        SELECT id, tenant_id FROM contacts
        WHERE phone = %s OR phone = %s
        LIMIT 1
    ''', (phone, phone.lstrip('+')))

    result = cursor.fetchone()
    conn.close()

    if result:
        return result[1], None

    return default_tenant_id, None


def store_message(db, tenant_id, lead_id, from_number, to_number, body, sid):
    """Store inbound SMS with tenant isolation."""
    conn = db.get_connection()
    cursor = conn.cursor()

    cursor.execute('''
        INSERT INTO sms_messages
            (tenant_id, lead_id, from_number, to_number, message_body,
             direction, twilio_sid, status)
        VALUES (%s, %s, %s, %s, %s, 'inbound', %s, 'received')
    ''', (tenant_id, lead_id, from_number, to_number, body, sid))

    conn.commit()
    conn.close()
