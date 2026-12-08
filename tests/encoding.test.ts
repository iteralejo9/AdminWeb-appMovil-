import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

const chars = (...codes: number[]) => String.fromCharCode(...codes);
const mojibake = new RegExp(`[${chars(0xc2)}-${chars(0xc5)}][${chars(0x80)}-${chars(0xbf)}${chars(0x2018)}-${chars(0x201e)}${chars(0x2020)}-${chars(0x2026)}${chars(0x20ac)}${chars(0x2122)}]|${chars(0xe2,0x20ac)}|${chars(0xfffd)}`);
const extensions = new Set(['.ts', '.tsx', '.js', '.css', '.html', '.json', '.md', '.ps1']);
function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => { const path = join(dir, name); return statSync(path).isDirectory() ? files(path) : extensions.has(extname(path)) ? [path] : []; });
}
test('archivos de texto UTF-8 sin BOM ni mojibake', () => {
  const problems: string[] = [];
  for (const path of [...files('src'), ...files('tests'), ...['index.html', 'package.json', 'tsconfig.json', 'vite.config.ts', 'README.md']]) {
    const bytes = readFileSync(path); const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    if (bom !== (extname(path) === '.ps1')) problems.push(`${path}: BOM incorrecto`);
    try { new TextDecoder('utf-8', { fatal: true }).decode(bytes).split('\n').forEach((line, i) => { if (mojibake.test(line)) problems.push(`${path}:${i + 1}: mojibake`); }); } catch { problems.push(`${path}: UTF-8 inválido`); }
  }
  assert.deepEqual(problems, []);
});
