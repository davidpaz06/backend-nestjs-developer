# Auth Framework

## authN vs authZ

Authentication (**authN**) and authorization (**authZ**) are different concerns with different lifecycles, and this skill keeps them structurally separate:

- **authN** gets its own context: `contexts/iam/modules/auth/`, structured exactly like any other DDD module — `application/`, `domain/`, `infrastructure/`, `presentation/`. Sessions persist in PostgreSQL by default, through the same data access layer as the rest of the project (`resonance-components/datahandler`). Reach for Redis (`shared/redis/`, mirroring `shared/database/`) only when the project has high-frequency session lookups (high traffic, needs native TTL) — that's an explicit upgrade, not the default.
- **authZ**, under static RBAC (the default — see below), is **not** its own module inside `iam/`. It has no domain: no entity, no repository, no persistent rules — just an enum and a guard reading a JWT claim. Building a DDD layer for that would be empty structure over an enum. It lives in `shared/`.

Building blocks that live in `shared/` because they're transversal to the whole app:

- `shared/guards/`: `AuthGuard`, `CsrfGuard`, `RoleGuard`
- `shared/strategies/`: `Jwt.strategy.ts`
- `shared/decorators/`: `@Public`, `@CurrentUser`, `@Roles`
- `shared/types/`: `role.enum.ts`

Guards register globally with `APP_GUARD` in the root module, in this order: `ThrottlerGuard`, `AuthGuard`, `CsrfGuard`, `RoleGuard` (see `references/bootstrap.md`). Controllers don't repeat them with `@UseGuards`. Any route that skips auth needs an explicit `@Public()` — there is no implicit public route.

## Cookies and token extraction

`main.ts` registers `cookie-parser`; without it `request.cookies` is undefined. `JwtStrategy` reads the token from the cookie, not from the `Authorization` header.

```typescript
// shared/strategies/Jwt.strategy.ts
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([(req: Request) => req?.cookies?.access_token ?? null]),
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      ignoreExpiration: false,
    });
  }

  validate(payload: JwtPayload) {
    return payload; // { sub, sid, tenantId?, roles }
  }
}

// auth.controller.ts: same options to set and to clear the cookie
const crossSite = config.get('COOKIE_SITE') === 'cross';
response.cookie('access_token', token, {
  httpOnly: true,
  secure: true,
  sameSite: crossSite ? 'none' : 'lax',
  path: '/',
  maxAge: 15 * 60 * 1000,
});
```

Chrome and Firefox accept `Secure` cookies on `http://localhost`; Safari needs HTTPS in development.

## `AuthGuard`

```typescript
// shared/guards/AuthGuard.ts
@Injectable()
export class AuthGuard extends PassportAuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      context.getHandler(),
      context.getClass(),
    ]);
    return isPublic ? true : super.canActivate(context);
  }
}
```

## CSRF

A cookie travels on its own, so every mutation is checked (see `references/contract.md`):

- **Both modes:** the `Origin` header must be the allowed front-end origin. A mutation without `Origin` is rejected, so `.http` files and scripts must send it.
- **Cross-site (`COOKIE_SITE=cross`):** authenticated mutations also need a signed token in `X-CSRF-Token`. Login and refresh return it as `data.csrfToken`; it is bound to the session id (`sid`).

```typescript
// shared/utils/csrf-token.ts
const sign = (value: string, secret: string) => createHmac('sha256', secret).update(value).digest('hex');

export function createCsrfToken(sid: string, secret: string) {
  const nonce = randomBytes(16).toString('hex');
  return `${nonce}.${sign(`${nonce}.${sid}`, secret)}`;
}

export function isValidCsrfToken(token: string, sid: string, secret: string) {
  const [nonce, signature = ''] = token.split('.');
  const expected = Buffer.from(sign(`${nonce}.${sid}`, secret));
  const received = Buffer.from(signature);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

// shared/guards/CsrfGuard.ts
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;

    if (request.headers.origin !== this.config.get('CORS_ORIGIN', 'http://localhost:5173')) {
      throw new ForbiddenException('Invalid origin');
    }
    // No user means a @Public route (login, refresh): the Origin check is its protection.
    if (this.config.get('COOKIE_SITE') !== 'cross' || !request.user) return true;

    const token = request.headers['x-csrf-token'];
    if (typeof token !== 'string' || !isValidCsrfToken(token, request.user.sid, this.config.getOrThrow('CSRF_SECRET'))) {
      throw new ForbiddenException('Invalid CSRF token');
    }
    return true;
  }
}
```

## Static RBAC (default)

Roles and their permissions are defined in code and embedded in the JWT at login. `RoleGuard` reads the claim, with no DB round-trip per request. It reads metadata from both the handler and the controller, so a class-level `@Roles` is enforced.

```typescript
// shared/types/role.enum.ts
export enum Role {
  ADMIN = 'admin',
  USER = 'user',
}

// shared/guards/RoleGuard.ts
@Injectable()
export class RoleGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[]>('roles', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;
    const { user } = context.switchToHttp().getRequest();
    return required.some((role) => user?.roles?.includes(role));
  }
}
```

## Migrating to dynamic RBAC

Move off static RBAC only when the project genuinely needs one of:

- Permission revocation that takes effect before the token expires.
- Roles/permissions administrable from the database instead of code.

When that's the case, this is an explicit architectural change, not a tweak:

1. Create `contexts/iam/modules/roles/` with real domain: `domain/entities/role.entity.ts`, `domain/entities/permission.entity.ts`, its own repository, the works.
2. `RoleGuard` stops reading the JWT claim directly and instead queries a `RolesPublicService` exposed by the new `roles` module (see `references/cross-context.md` for cross-context communication rules — this is exactly that pattern).

Don't build this preemptively. Static RBAC is the default because most projects don't need live revocation, and adding the dynamic layer early is unjustified structure.
