# Error Handling

Two kinds of error, two different jobs:

## Domain errors

Live in `contexts/[context]/modules/[module]/domain/errors/`. They represent business rule violations, not HTTP concerns, and extend a shared base:

```typescript
// shared/errors/domain-error.base.ts
export abstract class DomainError extends Error {
  abstract readonly code: string;
  abstract readonly statusCode: number;
}
```

```typescript
// contexts/sales/modules/sale/domain/errors/insufficient-stock.error.ts
export class InsufficientStockError extends DomainError {
  readonly code = 'INSUFFICIENT_STOCK';
  readonly statusCode = 409;

  constructor(productId: string) {
    super(`Insufficient stock for product ${productId}`);
  }
}
```

**Rule: `application/` services throw domain errors — `throw new InsufficientStockError(id)` — never `HttpException` directly.** Throwing HTTP exceptions from application or domain code is an anti-pattern (see "Throw HttpException from application/"); the filter below is the only place that knows about HTTP status codes for business errors.

## HTTP errors

Whatever NestJS or a library throws on its own: `ValidationPipe` failures, guard rejections, throttling (429), uncaught exceptions.

## Centralized capture

`ExceptionFormatterFilter` in `shared/filters/` catches everything and responds with the contract's error shape. **A 5xx never carries internal text to the client**: it answers with a generic message and logs the stack. It is registered with `APP_FILTER` (see `references/bootstrap.md`) so the logger can be injected.

```typescript
@Catch()
export class ExceptionFormatterFilter implements ExceptionFilter {
  constructor(private readonly logger: LoggerService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest();
    const response = http.getResponse();
    const status = this.statusOf(exception);

    let message: string | string[] = 'Internal server error';
    let error: string | undefined;

    if (status >= 500) {
      const cause = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error(`${request.method} ${request.url}: ${cause.message}`, cause.stack, ExceptionFormatterFilter.name);
    } else if (exception instanceof DomainError) {
      message = exception.message;
      error = exception.code;
    } else if (exception instanceof HttpException) {
      const body = exception.getResponse() as string | { message?: string | string[]; error?: string };
      message = typeof body === 'string' ? body : (body.message ?? exception.message);
      error = typeof body === 'string' ? undefined : body.error;
    } else {
      message = (exception as Error).message;
    }

    response.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      message,
      error,
    });
  }

  private statusOf(exception: unknown): number {
    if (exception instanceof DomainError) return exception.statusCode;
    if (exception instanceof HttpException) return exception.getStatus();
    // Express body-parser errors (payload too large...) are marked as safe to expose.
    const { status, expose } = (exception ?? {}) as { status?: number; expose?: boolean };
    return expose && typeof status === 'number' ? status : 500;
  }
}
```

## Database errors (SQLSTATE)

The database publishes an error catalog (project codes `AP...` plus the standard constraint codes) in its integration contract. The infrastructure layer translates them to `DomainError`; unknown codes pass through and become a generic 500.

```typescript
// shared/errors/database.error.ts
export class DatabaseDomainError extends DomainError {
  constructor(readonly code: string, readonly statusCode: number, message: string) {
    super(message);
  }
}

// One entry per SQLSTATE of the database's catalog. Messages are written here, never copied from the driver.
const CATALOG: Record<string, [code: string, status: number, message: string]> = {
  '23505': ['ALREADY_EXISTS', 409, 'The resource already exists'],
  '23503': ['INVALID_REFERENCE', 409, 'A referenced resource is missing or still in use'],
  '23514': ['RULE_VIOLATION', 422, 'The data breaks a business rule'],
  '23P01': ['OVERLAP', 409, 'The resource overlaps an existing one'],
  '42501': ['FORBIDDEN', 403, 'Operation not allowed'],
  '40001': ['CONFLICT_RETRY', 409, 'Concurrent change, try again'],
  AP101: ['EMAIL_TAKEN', 409, 'The email is already registered'], // example project code
};

export function toDomainError(error: unknown): unknown {
  const entry = CATALOG[(error as { code?: string })?.code ?? ''];
  return entry ? new DatabaseDomainError(...entry) : error;
}
```

## Transactions

- Don't leave multiple related writes without a shared transaction (`QueryRunner` or the data access library's equivalent) and a rollback path — see "Implicit or absent transaction."
- Never call an external service (email, payment gateway) from inside a database transaction block — see "Long-running transaction with external I/O." Do the external call before or after the transactional block, not inside it.
