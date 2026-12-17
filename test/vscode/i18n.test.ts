import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

async function collectTsFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectTsFiles(fullPath)));
    } else if (entry.name.endsWith('.ts')) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function collectPackageNlsPlaceholders(value: unknown, out: Set<string>): void {
  if (typeof value === 'string') {
    if (value.length > 2 && value.startsWith('%') && value.endsWith('%')) {
      out.add(value.slice(1, -1));
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectPackageNlsPlaceholders(item, out);
    }
    return;
  }
  if (value && typeof value === 'object') {
    for (const v of Object.values(value as Record<string, unknown>)) {
      collectPackageNlsPlaceholders(v, out);
    }
  }
}

function extractL10nKeysFromSource(source: string): string[] {
  const keys: string[] = [];
  const marker = 'vscode.l10n.t(';
  let pos = 0;

  while (pos < source.length) {
    const idx = source.indexOf(marker, pos);
    if (idx === -1) {
      break;
    }
    let cursor = idx + marker.length;
    while (cursor < source.length && (source[cursor] === ' ' || source[cursor] === '\t' || source[cursor] === '\n' || source[cursor] === '\r')) {
      cursor += 1;
    }
    const quote = source[cursor];
    if (quote !== "'" && quote !== '"') {
      pos = cursor + 1;
      continue;
    }
    cursor += 1;
    let decoded = '';
    while (cursor < source.length) {
      const ch = source[cursor];
      if (ch === '\\' && cursor + 1 < source.length) {
        const next = source[cursor + 1];
        if (next === 'n') {
          decoded += '\n';
        } else if (next === 'r') {
          decoded += '\r';
        } else if (next === 't') {
          decoded += '\t';
        } else {
          decoded += next;
        }
        cursor += 2;
        continue;
      }
      if (ch === quote) {
        cursor += 1;
        break;
      }
      decoded += ch;
      cursor += 1;
    }
    keys.push(decoded);
    pos = cursor;
  }

  return keys;
}

function extractPlaceholders(text: string): string[] {
  const placeholders = new Set<string>();
  let pos = 0;
  while (pos < text.length) {
    const open = text.indexOf('{', pos);
    if (open === -1) {
      break;
    }
    const close = text.indexOf('}', open + 1);
    if (close === -1) {
      break;
    }
    const inner = text.slice(open + 1, close);
    if (inner.length > 0 && [...inner].every((c) => c >= '0' && c <= '9')) {
      placeholders.add(`{${inner}}`);
    }
    pos = close + 1;
  }
  return [...placeholders].sort();
}

describe('i18n bundles and manifest localization', () => {
  it('keeps package.json %key% placeholders in sync with package.nls.json and package.nls.zh-cn.json', async () => {
    const pkg = JSON.parse(await fs.readFile(path.resolve('package.json'), 'utf8')) as Record<string, unknown>;
    const nlsEn = JSON.parse(await fs.readFile(path.resolve('package.nls.json'), 'utf8')) as Record<string, string>;
    const nlsZh = JSON.parse(await fs.readFile(path.resolve('package.nls.zh-cn.json'), 'utf8')) as Record<string, string>;

    expect(pkg.l10n).toBe('./l10n');

    const manifestKeys = new Set<string>();
    collectPackageNlsPlaceholders(pkg, manifestKeys);
    const expectedKeys = [...manifestKeys].sort();

    expect(Object.keys(nlsEn).sort()).toEqual(expectedKeys);
    expect(Object.keys(nlsZh).sort()).toEqual(expectedKeys);

    for (const key of expectedKeys) {
      expect(nlsEn[key].trim().length, `package.nls.json missing value for ${key}`).toBeGreaterThan(0);
      expect(nlsZh[key].trim().length, `package.nls.zh-cn.json missing value for ${key}`).toBeGreaterThan(0);
    }
  });

  it('keeps all vscode.l10n.t() calls in sync with l10n/bundle.l10n.json and l10n/bundle.l10n.zh-cn.json', async () => {
    const files = await collectTsFiles(path.resolve('src'));
    const usedKeys = new Set<string>();
    for (const file of files) {
      const content = await fs.readFile(file, 'utf8');
      for (const key of extractL10nKeysFromSource(content)) {
        usedKeys.add(key);
      }
    }

    const bundleEn = JSON.parse(
      await fs.readFile(path.resolve('l10n/bundle.l10n.json'), 'utf8'),
    ) as Record<string, string>;
    const bundleZh = JSON.parse(
      await fs.readFile(path.resolve('l10n/bundle.l10n.zh-cn.json'), 'utf8'),
    ) as Record<string, string>;

    const expectedKeys = [...usedKeys].sort();
    expect(Object.keys(bundleEn).sort()).toEqual(expectedKeys);
    expect(Object.keys(bundleZh).sort()).toEqual(expectedKeys);

    for (const key of expectedKeys) {
      expect(bundleEn[key]).toBe(key);
      expect(bundleZh[key].trim().length, `Empty zh-cn translation for: ${key}`).toBeGreaterThan(0);
      expect(
        extractPlaceholders(bundleZh[key]),
        `Placeholder mismatch in zh-cn translation for: ${key}`,
      ).toEqual(extractPlaceholders(key));
    }
  });
});
