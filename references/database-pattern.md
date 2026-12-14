# Database & Data Access Layer

All database access and query execution goes through **`@resonance-components/datahandler`** (`pnpm add @resonance-components/datahandler pg`). Check that library's own documentation for anything not covered here; this section only covers where it plugs into the project structure.

## Connection role

`DATABASE_URL` uses a login role that is a **member of `app_rw`** (for example `app_api`). Never the owner or a superuser: they bypass grants and, with `BYPASSRLS`, tenant isolation.

## Configuration

Configuration lives in `src/shared/database/`:

- `database.provider.ts`: builds the `Database` instance from `ConfigService`.
- `database.service.ts`: the tenant transaction helper.
- `database.module.ts`: exposes both. Must carry `@Global()` so it doesn't need re-importing per module.

```typescript
// shared/database/database.provider.ts
import Database from '@resonance-components/datahandler';

export const databaseProvider = {
  provide: Database,
  inject: [ConfigService],
  useFactory: (config: ConfigService) =>
    Database.getInstance({ connectionString: config.getOrThrow('DATABASE_URL') }, {}),
};

// shared/database/database.module.ts
@Global()
@Module({
  providers: [databaseProvider, DatabaseService],
  exports: [databaseProvider, DatabaseService],
})
export class DatabaseModule {}
```

## Tenant transactions

In a multi-tenant project every query on tenant data runs inside a transaction that sets the tenant first. The setting is local to the transaction, so it never leaks to another request through the pool. The tenant id comes from the verified JWT, never from the request body.

```typescript
// shared/database/database.service.ts
type Transaction = Awaited<ReturnType<Database['transaction']>>;

@Injectable()
export class DatabaseService {
  constructor(private readonly db: Database) {}

  async withTenant<T>(tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    const tx = await this.db.transaction();
    try {
      await tx.query(`SELECT set_config('app.tenant_id', $1, true)`, [tenantId]);
      const result = await work(tx);
      await tx.commit();
      return result;
    } catch (error) {
      await tx.rollback().catch(() => undefined); // a failed commit is already finalized
      throw toDomainError(error); // see references/error-handling.md
    }
  }
}
```

SQLSTATEs from single statements outside a transaction (`db.query`) go through `toDomainError` too. Note: `datahandler` 1.0.0 wraps errors raised by `commit()` (deferred constraints, some serialization failures), which lose their SQLSTATE and surface as a 500.

Each module's data access layer is split in two, per the DDD conventions in `references/ddd-conventions.md`:

- `infrastructure/[module].queries.ts` — the raw SQL / query strings.
- `infrastructure/[module].repository.ts` — implements the module's `domain/[module].repository.interface.ts`, using the queries above through `datahandler`.

The repository interface belongs to `domain/` and must never leak ORM or query-builder types — see the "Repository leaking ORM" anti-pattern in `references/anti-patterns.md`. It returns domain entities or primitives, never a query builder or raw row type.
