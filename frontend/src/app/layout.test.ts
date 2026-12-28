import { describe, expect, it, vi } from 'vitest';

vi.mock('next/font/google', () => {
  const font = () => ({ className: 'font', variable: 'font-var' });
  return { Inter: font, Bodoni_Moda: font, Montserrat: font, Cormorant_Garamond: font };
});

describe('metadados do site', () => {
  it('usa o nome e a descrição da loja', async () => {
    const { metadata } = await import('./layout');

    expect(metadata.title).toBe('Embare Pearls — Joias em ouro e prata');
    expect(metadata.description).toBe(
      'Brincos, colares, anéis e pulseiras da Embare Pearls. 5% de desconto no Pix e cartão em até 6x sem juros.',
    );
  });
});
