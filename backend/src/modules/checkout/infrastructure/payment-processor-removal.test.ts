import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const backendDir = path.resolve(__dirname, '../../../..');
const srcDir = path.join(backendDir, 'src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return full === __filename ? [] : [full];
  });
}

function filesMatching(pattern: RegExp): string[] {
  return sourceFiles(srcDir)
    .filter((file) => pattern.test(readFileSync(file, 'utf8')))
    .map((file) => path.relative(backendDir, file));
}

describe('remoção do Stripe', () => {
  it('ASA-35: package.json não depende do pacote stripe', () => {
    const pkg = JSON.parse(readFileSync(path.join(backendDir, 'package.json'), 'utf8'));
    const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.optionalDependencies });

    expect(names.filter((name) => /stripe/i.test(name))).toEqual([]);
  });

  it('ASA-36: nenhum arquivo de src lê variáveis STRIPE_', () => {
    expect(filesMatching(/STRIPE_/i)).toEqual([]);
  });

  it('ASA-35 a ASA-38: nenhum arquivo de src cita stripe', () => {
    expect(filesMatching(/stripe/i)).toEqual([]);
  });
});
