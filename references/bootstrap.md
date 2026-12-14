# Application Bootstrap

Every project (simple or full) wires the same non-negotiables. `main.ts` holds the HTTP setup; the root module holds everything that needs dependency injection (guards, filter). Check both before calling a project "bootstrapped". The values come from `references/contract.md`.

```bash
pnpm add @nestjs/config @nestjs/throttler @nestjs/passport @nestjs/jwt passport passport-jwt cookie-parser helmet class-validator class-transformer
pnpm add -D @types/cookie-parser @types/passport-jwt
```

## `main.ts`

```typescript
// main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from '@/app/app.module';
import { ResponseFormatterInterceptor } from '@/shared/interceptors/ResponseFormatter.interceptor';
import { LoggerService } from '@/shared/logger/logger.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get(ConfigService);
  app.useLogger(app.get(LoggerService));

  app.setGlobalPrefix('api/v1');

  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.get('CORS_ORIGIN', 'http://localhost:5173'),
    credentials: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    allowedHeaders: 'Content-Type, Accept, Authorization, X-CSRF-Token',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalInterceptors(new ResponseFormatterInterceptor());
  // Swagger setup (SwaggerModule.setup) goes here for full projects.

  await app.listen(config.get('PORT', 3000));
}
bootstrap();
```

## Root module: rate limit, guards and filter

Anything that needs DI is registered with `APP_GUARD` / `APP_FILTER`, not in `main.ts`. Guards run in the order they are listed.

```typescript
// app/app.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60000, limit: 20 }]),
    LoggerModule,
    DatabaseModule,
    // feature modules
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RoleGuard },
    { provide: APP_FILTER, useClass: ExceptionFormatterFilter },
  ],
})
export class AppModule {}
```

A project without auth keeps `ThrottlerGuard` and the filter. Any route that doesn't require auth must be marked explicitly with `@Public()`; see `references/auth-pattern.md`. The default store counts requests in memory, per instance: use a shared store when running several instances, and set Express `trust proxy` behind a reverse proxy.

## Response shapes

```typescript
// shared/interceptors/ResponseFormatter.interceptor.ts
@Injectable()
export class ResponseFormatterInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const response = context.switchToHttp().getResponse();
    return next.handle().pipe(
      map((data) => ({
        statusCode: response.statusCode,
        message: 'OK',
        data,
        timestamp: new Date().toISOString(),
      })),
    );
  }
}
```

Error response (from `ExceptionFormatterFilter`, see `references/error-handling.md`):

```typescript
{
  statusCode: number;
  timestamp: string;
  path: string;
  method: string;
  message: string | string[];
  error?: string;
}
```
