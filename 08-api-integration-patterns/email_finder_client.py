"""
Email Finder API Client

Waterfall email finder that queries multiple data sources.
Demonstrates composite authentication, credit tracking,
and domain normalization.
"""

import os
import logging
import requests
from typing import Dict, Any

logger = logging.getLogger(__name__)

API_KEY = os.environ.get('EMAIL_FINDER_KEY')
API_SECRET = os.environ.get('EMAIL_FINDER_SECRET')
API_URL = "https://api.example.com/v2/email-finder"


def find_email(domain: str, first_name: str, last_name: str) -> Dict[str, Any]:
    """
    Find a professional email address for a person at a company.

    The API charges per verified result — risky/unverified results
    are free. Credit usage is included in the response so callers
    can track spend.
    """
    if not API_KEY or not API_SECRET:
        logger.error("Email finder credentials not configured")
        return {
            'success': False,
            'error': 'Credentials not configured',
            'email': None,
        }

    # Normalize domain — strip protocol and www prefix
    domain = domain.lower().replace('www.', '').replace('https://', '').replace('http://', '')

    # Composite authentication: key.secret as bearer token
    auth_token = f"{API_KEY}.{API_SECRET}"

    headers = {
        'Authorization': f'Bearer {auth_token}',
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    }

    payload = {
        'domain': domain,
        'fname': first_name,
        'lname': last_name,
    }

    try:
        response = requests.post(API_URL, headers=headers, json=payload, timeout=30)

        if response.status_code == 201:
            data = response.json()
            return {
                'success': True,
                'email': data.get('email'),
                'status': data.get('status', 'Unknown'),
                'verified': data.get('status') == 'Verified',
                'credit_charged': data.get('credit_charged', False),
                'credits_remaining': data.get('total_credits'),
            }
        elif response.status_code == 404:
            return {
                'success': False,
                'error': 'Email not found',
                'email': None,
            }
        elif response.status_code == 403:
            logger.warning("Insufficient credits for email finder")
            return {
                'success': False,
                'error': 'Insufficient credits',
                'email': None,
            }
        else:
            return {
                'success': False,
                'error': f'API error: {response.status_code}',
                'email': None,
            }

    except Exception as e:
        logger.error(f"Email finder error: {e}")
        return {'success': False, 'error': str(e), 'email': None}
