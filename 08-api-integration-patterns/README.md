# API Integration Patterns

Clean REST API client patterns with environment-based configuration, error classification, and graceful degradation.

## Patterns Demonstrated

### Configuration Guard
Every service checks if its API key is configured before making requests. This prevents cryptic 401 errors in environments where the service isn't set up yet.

### Error Classification
API responses are mapped to structured error types:
- **401** → Invalid credentials (configuration problem)
- **429** → Rate limit (retry later)
- **404** → Resource not found (expected in search scenarios)
- **403** → Quota exhausted (billing problem)

### Credit/Quota Tracking
Services that charge per-request include credit information in the response. Callers can check remaining credits and decide whether to continue.

### Composite Authentication
Some APIs use multi-part authentication (key + secret combined into a single bearer token). The composition logic is encapsulated in the service, not leaked to callers.

### Session Reuse
For services making multiple requests, a `requests.Session` is used with pre-configured headers. This reuses TCP connections and avoids repeating auth setup.
