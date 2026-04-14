"""
Google Calendar OAuth 2.0 Flow

Complete authorization code flow with CSRF protection, token exchange,
user info fetch, and tenant-scoped token storage with upsert semantics.
"""

import os
import secrets
import urllib.parse
import logging
from datetime import datetime, timedelta

import requests
from flask import redirect, request, session, url_for, g, jsonify

logger = logging.getLogger(__name__)

GOOGLE_CALENDAR_SCOPES = [
    'https://www.googleapis.com/auth/calendar.readonly',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/userinfo.email'
]


def get_redirect_uri() -> str:
    """Build the OAuth callback URI, upgrading to HTTPS in production."""
    base_url = request.host_url.rstrip('/')
    if os.environ.get('FLASK_ENV') == 'production':
        base_url = base_url.replace('http://', 'https://')
    return f'{base_url}/oauth/google-calendar/callback'


def authorize():
    """
    Initiate the OAuth flow. Generates a cryptographic state parameter
    for CSRF protection and redirects to Google's consent screen.
    """
    client_id = os.environ.get('GOOGLE_CLIENT_ID')
    if not client_id:
        return jsonify({'error': 'OAuth not configured'}), 500

    state = secrets.token_urlsafe(32)
    session['gcal_oauth_state'] = state

    params = {
        'client_id': client_id,
        'redirect_uri': get_redirect_uri(),
        'response_type': 'code',
        'scope': ' '.join(GOOGLE_CALENDAR_SCOPES),
        'access_type': 'offline',
        'prompt': 'consent',
        'state': state
    }

    auth_url = f'https://accounts.google.com/o/oauth2/v2/auth?{urllib.parse.urlencode(params)}'
    return redirect(auth_url)


def callback(db):
    """
    Handle the OAuth callback. Validates state, exchanges the authorization
    code for tokens, fetches user info, and stores tokens per-tenant.
    """
    error = request.args.get('error')
    if error:
        session.pop('gcal_oauth_state', None)
        return jsonify({'error': f'Authorization failed: {error}'}), 400

    code = request.args.get('code')
    state = request.args.get('state')

    # CSRF protection: validate state parameter
    if state != session.get('gcal_oauth_state'):
        session.pop('gcal_oauth_state', None)
        return jsonify({'error': 'Invalid state parameter'}), 400

    client_id = os.environ.get('GOOGLE_CLIENT_ID')
    client_secret = os.environ.get('GOOGLE_CLIENT_SECRET')

    if not client_id or not client_secret:
        return jsonify({'error': 'OAuth credentials not configured'}), 500

    # Exchange authorization code for tokens
    token_response = requests.post('https://oauth2.googleapis.com/token', data={
        'client_id': client_id,
        'client_secret': client_secret,
        'code': code,
        'grant_type': 'authorization_code',
        'redirect_uri': get_redirect_uri()
    })

    if token_response.status_code != 200:
        logger.error(f"Token exchange failed: {token_response.text}")
        return jsonify({'error': 'Failed to exchange authorization code'}), 400

    tokens = token_response.json()
    access_token = tokens.get('access_token')
    refresh_token = tokens.get('refresh_token')
    expires_in = tokens.get('expires_in', 3600)

    # Fetch the authorized user's email
    user_info = requests.get(
        'https://www.googleapis.com/oauth2/v2/userinfo',
        headers={'Authorization': f'Bearer {access_token}'}
    )
    email = user_info.json().get('email', '') if user_info.status_code == 200 else ''

    tenant_id = g.tenant.tenant_id
    token_expiry = datetime.now() + timedelta(seconds=expires_in)

    try:
        conn = db.get_connection()
        cursor = conn.cursor()

        # Upsert: insert or update tokens, preserving existing refresh_token
        # Google only sends refresh_token on first authorization — COALESCE
        # ensures we don't overwrite a valid refresh token with NULL.
        cursor.execute('''
            INSERT INTO google_calendar_tokens
                (tenant_id, access_token, refresh_token, token_expiry, email, updated_at)
            VALUES (%s, %s, %s, %s, %s, NOW())
            ON CONFLICT (tenant_id) DO UPDATE SET
                access_token = EXCLUDED.access_token,
                refresh_token = COALESCE(EXCLUDED.refresh_token,
                                         google_calendar_tokens.refresh_token),
                token_expiry = EXCLUDED.token_expiry,
                email = EXCLUDED.email,
                updated_at = NOW()
        ''', (tenant_id, access_token, refresh_token, token_expiry, email))

        conn.commit()
        conn.close()

        session.pop('gcal_oauth_state', None)
        logger.info(f"Google Calendar connected for tenant {tenant_id}: {email}")

        return redirect(url_for('settings') + '?gcal_connected=1')

    except Exception as e:
        logger.error(f"Failed to store tokens: {e}")
        return jsonify({'error': 'Failed to save tokens'}), 500
