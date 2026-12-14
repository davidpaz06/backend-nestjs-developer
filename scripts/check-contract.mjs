#!/usr/bin/env node
// check-contract.mjs
// Fails when references/contract.md differs between the sibling skills installed next to this one.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILLS = ['backend-nestjs-developer', 'sql-architect', 'frontend-react-developer', 'uxperience'];
const own = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const expected = read(join(own, 'references', 'contract.md'));

let compared = 0;
let failed = 0;
for (const name of SKILLS) {
  const dir = join(own, '..', name);
  if (!existsSync(dir)) {
    console.log(`skip  ${name} (not installed next to this skill)`);
    continue;
  }
  const file = join(dir, 'references', 'contract.md');
  const same = existsSync(file) && read(file) === expected;
  console.log(`${same ? 'ok  ' : 'FAIL'}  ${name}`);
  compared += 1;
  if (!same) failed += 1;
}
if (compared < 2) console.log('warning: no sibling skill to compare against');
process.exit(failed ? 1 : 0);
