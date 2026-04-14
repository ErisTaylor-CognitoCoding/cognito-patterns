"""
Domain Search API Client

REST client for a B2B email discovery service. Demonstrates
environment-based configuration, error classification by HTTP status,
and structured response formatting.
"""

import os
import logging
import requests
from typing import Dict, Any

logger = logging.getLogger(__name__)

API_KEY = os.environ.get('DOMAIN_SEARCH_API_KEY', '')
BASE_URL = 'https://api.example.com/v2'


def is_configured() -> bool:
    """Check if the API is ready to use."""
    return bool(API_KEY)


def search_domain(domain: str, limit: int = 10) -> Dict[str, Any]:
    """
    Search for email addresses associated with a company domain.

    Returns a structured response with emails, company info, and
    the detected email pattern (e.g. {first}.{last}@domain.com).

    Error responses are classified by type so callers can handle
    them appropriately (retry on rate limit, alert on auth failure).
    """
    if not API_KEY:
        return {
            'success': False,
            'error': 'API key not configured',
            'error_type': 'configuration',
        }

    try:
        response = requests.get(
            f'{BASE_URL}/domain-search',
            params={
                'domain': domain,
                'api_key': API_KEY,
                'limit': limit,
            },
            timeout=15,
        )

        if response.status_code == 200:
            data = response.json().get('data', {})
            return {
                'success': True,
                'domain': domain,
                'organization': data.get('organization', ''),
                'emails': data.get('emails', []),
                'pattern': data.get('pattern', ''),
                'total': data.get('emails_count', 0),
            }
        elif response.status_code == 401:
            return {
                'success': False,
                'error': 'Invalid API key',
                'error_type': 'auth',
            }
        elif response.status_code == 429:
            return {
                'success': False,
                'error': 'Rate limit exceeded',
                'error_type': 'rate_limit',
            }
        else:
            return {
                'success': False,
                'error': f'API error: {response.status_code}',
                'error_type': 'api',
            }

    except requests.Timeout:
        logger.error(f"Domain search timeout for {domain}")
        return {'success': False, 'error': 'Request timeout', 'error_type': 'timeout'}
    except Exception as e:
        logger.error(f"Domain search error: {e}")
        return {'success': False, 'error': str(e), 'error_type': 'unknown'}
