# Logging

The logger is an **injectable service** that extends Nest's `ConsoleLogger`, never instantiated with `new Logger()` (not even inside the service: once it is the app logger, an inner `Logger` would call itself back). This is what lets you swap NestJS's internal logger in `main.ts` and inject the same logger anywhere via DI without re-importing a module.

```typescript
// shared/logger/logger.module.ts
@Global()
@Module({
  providers: [LoggerService],
  exports: [LoggerService],
})
export class LoggerModule {}
```

```typescript
// shared/logger/logger.service.ts
import { ConsoleLogger, Injectable } from '@nestjs/common';

@Injectable()
export class LoggerService extends ConsoleLogger {}
```

`LoggerModule` is `@Global()` and imported once, in `app.module.ts` — same as `DatabaseModule`. In `main.ts`, replace Nest's internal logger with it: `app.useLogger(app.get(LoggerService))`.

Usage in any service:

```typescript
constructor(private readonly logger: LoggerService) {}

this.logger.log('Creating user', UserService.name);
```

Never swallow an exception without logging it or re-throwing — see the "Swallowed exception" anti-pattern in `references/anti-patterns.md`.
