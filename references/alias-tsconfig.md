# `@` Alias / `tsconfig.json` Paths

Every project this skill scaffolds configures the `@` alias to `./src` — no `../../` relative imports across module boundaries.

```json
// tsconfig.json
{
  "compilerOptions": {
    "baseUrl": "./",
    "paths": {
      "@/*": ["src/*"]
    }
  }
}
```

`tsc` checks `paths` but doesn't rewrite them: the compiled code still says `require('@/...')` and Node fails with `Cannot find module`. Rewrite them after compiling with `tsc-alias` (`pnpm add -D tsc-alias`):

```json
// package.json (excerpt)
{
  "scripts": {
    "build": "nest build && tsc-alias -p tsconfig.build.json",
    "start:prod": "node dist/main.js"
  }
}
```

`tsconfig-paths/register` alone is not enough for `dist/`: it resolves `@/*` to `src/`, where only the `.ts` files are. Keep it for running the sources directly (`ts-node`, tests).

Import style throughout the project:

```typescript
// Correct
import { LoggerService } from '@/shared/logger/logger.service';

// Wrong — relative import crossing module boundaries
import { LoggerService } from '../../../shared/logger/logger.service';
```
