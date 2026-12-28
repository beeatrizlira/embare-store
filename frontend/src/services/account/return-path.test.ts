import { describe, expect, it } from 'vitest';
import { safeReturnPath } from './return-path';

describe('safeReturnPath', () => {
  it('aceita caminho interno', () => {
    expect(safeReturnPath('/carrinho')).toBe('/carrinho');
    expect(safeReturnPath('/minha-conta/pedidos/EMB-1?x=1')).toBe('/minha-conta/pedidos/EMB-1?x=1');
  });

  it.each([
    ['//site.com'],
    ['https://site.com'],
    ['/\\site.com'],
    ['/\t/site.com'],
    ['carrinho'],
    [''],
    [null],
    [undefined],
  ])('%s → /minha-conta', (raw) => {
    expect(safeReturnPath(raw)).toBe('/minha-conta');
  });
});
