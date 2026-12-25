import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = new URL('./', import.meta.url);
test('all live API scripts import the opt-in guard before any other code', () => {
  const files = readdirSync(dir).filter(name => /^check-api-.*\.mjs$/.test(name));
  assert.ok(files.length >= 4);
  for (const file of files) {
    const code = readFileSync(new URL(file, dir), 'utf8');
    assert.match(code, /^(?:\s*\/\/[^\n]*\n)*\s*import '\.\/require-paid-api\.mjs';/, file);
  }
});

test('missing opt-in blocks the standalone guard even with a host argument', () => {
  // Only run the guard. This test must never invoke a live API script.
  const guard = fileURLToPath(new URL('require-paid-api.mjs', dir));
  for (const args of [[], ['mock-host'], ['mock-host', '--allow-paid-api']]) {
    const result = spawnSync(process.execPath, [guard, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Blocked paid API test/);
  }
});
