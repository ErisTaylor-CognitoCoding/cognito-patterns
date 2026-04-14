"""
Multi-Tenant Resolution Engine

Resolves HTTP request hostnames to tenant contexts using subdomain detection
and row-level data isolation. All database queries downstream filter by the
resolved tenant_id.
"""

from dataclasses import dataclass
from typing import Optional


@dataclass
class Tenant:
    """Immutable tenant context attached to each request."""
    tenant_id: str
    subdomain: str
    is_demo: bool
    display_name: str


class TenantManager:
    """
    Resolves hostnames to tenant contexts.

    Uses a static registry for known tenants and dynamic provisioning
    for demo subdomains. Row-level filtering is enforced downstream —
    this class only handles identification.
    """

    TENANTS = {
        'demo_business': Tenant(
            tenant_id='demo_business',
            subdomain='demo.business.example.app',
            is_demo=True,
            display_name='Demo - Business Dashboard'
        ),
        'production': Tenant(
            tenant_id='acme_corp',
            subdomain='acme.example.app',
            is_demo=False,
            display_name='Acme Corp - Dashboard'
        ),
        'dev': Tenant(
            tenant_id='acme_corp',
            subdomain='localhost',
            is_demo=False,
            display_name='Dashboard Development'
        )
    }

    @classmethod
    def get_tenant_from_host(cls, hostname: str) -> Optional[Tenant]:
        """
        Resolve a hostname to a Tenant.

        Priority order matters for security:
        1. Demo subdomains — checked first to prevent spoofing
        2. Exact hostname matches — production tenants
        3. Development environment fallback
        """
        hostname = hostname.split(':')[0].lower().strip()

        # PRIORITY 1: Demo subdomains (security-critical — must check first)
        if hostname.startswith('demo.') and hostname.endswith('.example.app'):
            parts = hostname.replace('.example.app', '').split('.')
            if len(parts) >= 2 and parts[0] == 'demo':
                division = parts[1]
                demo_tenant_id = f'demo_{division}'

                if demo_tenant_id in cls.TENANTS:
                    return cls.TENANTS[demo_tenant_id]

                # Auto-provision unknown demo tenants
                return Tenant(
                    tenant_id=demo_tenant_id,
                    subdomain=hostname,
                    is_demo=True,
                    display_name=f'Demo - {division.title()} Dashboard'
                )

        # PRIORITY 2: Exact subdomain matches (production tenants)
        for tenant in cls.TENANTS.values():
            if tenant.subdomain == hostname:
                return tenant

        # PRIORITY 3: Development environment fallback
        if 'localhost' in hostname or '127.0.0.1' in hostname:
            return cls.TENANTS.get('dev')

        return None


def tenant_middleware(app):
    """
    Flask middleware that resolves and injects tenant context.
    Rejects requests that don't match any known tenant.
    """
    from flask import g, request, jsonify

    @app.before_request
    def resolve_tenant():
        # Skip tenant resolution for health checks and static assets
        if request.path in ('/health', '/favicon.ico'):
            return

        tenant = TenantManager.get_tenant_from_host(request.host)
        if tenant is None:
            return jsonify({'error': 'Unknown tenant'}), 404

        g.tenant = tenant

    return app
