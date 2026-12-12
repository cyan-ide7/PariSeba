# Pariseva API Specification

All endpoints live under `/v1` and use JSON for request and response bodies.

## Error format

Every error response uses a consistent JSON structure:

```json
{
  "code": "ERROR_CODE",
  "message": "Human readable explanation",
  "details": {}
}
```

Every request is assigned an `X-Request-Id` header and logged in structured JSON via `pino`.

## Step 0: Health Check

### `GET /v1/health`

Returns service status and database connectivity.

**Response (`200 OK` or `503 Service Unavailable` when DB is unreachable):**

```json
{
  "status": "ok",
  "service": "pariseva-api",
  "version": "0.1.0",
  "timestamp": "2026-12-10T15:30:00.000Z",
  "database": "connected"
}
```
