import { describe, expect, it } from 'vitest';
import { headerData } from './data';

describe('links do menu', () => {
  it('Coleções aponta para /colecoes, sem acento no endereço', () => {
    expect(headerData.sidebarLinks.find((link) => link.name === 'Coleções')?.href).toBe('/colecoes');
  });
});
