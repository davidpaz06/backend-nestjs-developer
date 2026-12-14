# Contrato común

Idéntico en `backend-nestjs-developer`, `sql-architect`, `frontend-react-developer` y `uxperience`. Si cambia, cambia en las cuatro copias; `node scripts/check-contract.mjs` detecta divergencias.

- Gestor de paquetes: `pnpm`.
- Éxito: `{ statusCode, message, data, timestamp }` (sin `success`).
- Error: `{ statusCode, timestamp, path, method, message: string | string[], error?: string }`.
- Auth: JWT en cookie `httpOnly`; el front envía `credentials: 'include'`.
- CSRF:
  - Mismo sitio: `SameSite=Lax`, `Secure` y validar `Origin` en mutaciones.
  - Sitios distintos: `SameSite=None; Secure` y token CSRF firmado, entregado en el cuerpo de una respuesta y enviado en `X-CSRF-Token`.
- CORS en desarrollo: `http://localhost:5173`. API: puerto 3000.
- BD: la app conecta con un rol miembro de `app_rw`, nunca con el propietario.
- Multi-tenant: `set_config('app.tenant_id', $1, true)` en cada transacción.
- Los SQLSTATE del catálogo de la BD se traducen a `DomainError`.
- Antes de terminar: compilar y pasar tests; declarar lo no verificado.
