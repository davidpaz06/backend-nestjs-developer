# Shared contract

Identical in `backend-nestjs-developer`, `sql-architect`, `frontend-react-developer` and `uxperience`. If it changes, it changes in all four copies; `node scripts/check-contract.mjs` detects divergences.

- Package manager: `pnpm`.
- Success: `{ statusCode, message, data, timestamp }` (no `success`).
- Error: `{ statusCode, timestamp, path, method, message: string | string[], error?: string }`.
- Auth: JWT in an `httpOnly` cookie; the frontend sends `credentials: 'include'`.
- CSRF:
  - Same site: `SameSite=Lax`, `Secure` and validate `Origin` on mutations.
  - Different sites: `SameSite=None; Secure` and a signed CSRF token, delivered in a response body and sent in `X-CSRF-Token`.
- CORS in development: `http://localhost:5173`. API: port 3000.
- Database: the app connects with a role that is a member of `app_rw`, never as the owner.
- Multi-tenant: `set_config('app.tenant_id', $1, true)` in every transaction.
- SQLSTATE codes from the database catalog are translated to `DomainError`.
- Before finishing: compile and pass the tests; state what was not verified.
