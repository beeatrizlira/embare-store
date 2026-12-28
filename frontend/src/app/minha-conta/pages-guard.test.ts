import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ACCOUNT_DIR = __dirname;

const pages = readdirSync(ACCOUNT_DIR, { recursive: true, encoding: 'utf8' })
  .filter((file) => path.basename(file) === 'page.tsx')
  .sort();

describe('CONTA-26: guarda de sessão em toda página de /minha-conta', () => {
  it('encontra as páginas da área da conta', () => {
    expect(pages).toEqual(
      expect.arrayContaining(['dados/page.tsx', 'excluir/page.tsx', 'page.tsx', 'pedidos/[numero]/page.tsx', 'senha/page.tsx'].map(path.normalize)),
    );
  });

  it.each(pages)('%s chama requireAccount(', (page) => {
    expect(readFileSync(path.join(ACCOUNT_DIR, page), 'utf8')).toContain('requireAccount(');
  });
});
