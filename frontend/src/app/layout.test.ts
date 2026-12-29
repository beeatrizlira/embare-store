import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

type LocalFontOptions = {
  src: string | { path: string }[];
  variable?: string;
};

const fontCalls = vi.hoisted(() => [] as LocalFontOptions[]);

vi.mock('next/font/local', () => ({
  default: (options: LocalFontOptions) => {
    fontCalls.push(options);
    return { className: 'font', variable: 'font-var' };
  },
}));

const appDir = resolve(__dirname);

function fontPaths(options: LocalFontOptions): string[] {
  return typeof options.src === 'string'
    ? [options.src]
    : options.src.map((s) => s.path);
}

describe('metadados do site', () => {
  it('usa o nome e a descrição da loja', async () => {
    const { metadata } = await import('./layout');

    expect(metadata.title).toBe('Embare Pearls — Joias em ouro e prata');
    expect(metadata.description).toBe(
      'Brincos, colares, anéis e pulseiras da Embare Pearls. 5% de desconto no Pix e cartão em até 6x sem juros.',
    );
  });
});

describe('fontes do site', () => {
  it('mantém as variáveis CSS usadas nos estilos', async () => {
    await import('./layout');

    expect(fontCalls.map((f) => f.variable).filter(Boolean)).toEqual([
      '--font-bodoni-moda',
      '--font-montserrat',
      '--font-comorant',
    ]);
  });

  it('serve arquivos woff2 do repositório, cada um com a licença OFL ao lado', async () => {
    await import('./layout');

    const files = fontCalls.flatMap(fontPaths).map((p) => resolve(appDir, p));
    expect(files).toHaveLength(8);
    for (const file of files) {
      expect(file).toMatch(/\.woff2$/);
      expect(existsSync(file), file).toBe(true);
      expect(existsSync(resolve(dirname(file), 'OFL.txt')), file).toBe(true);
    }
  });
});
