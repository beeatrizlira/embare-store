import { describe, expect, it } from 'vitest';
import { corsOrigins } from './cors-origins';

describe('corsOrigins', () => {
  it('lê as origens separadas por vírgula, sem espaços nem itens vazios', () => {
    expect(corsOrigins({ CORS_ORIGINS: ' https://loja.test , https://www.loja.test,, ' })).toEqual([
      'https://loja.test',
      'https://www.loja.test',
    ]);
  });

  it('sem a variável, ou com ela vazia, libera só o Next do desenvolvimento', () => {
    expect(corsOrigins({})).toEqual(['http://localhost:3000']);
    expect(corsOrigins({ CORS_ORIGINS: ' ' })).toEqual(['http://localhost:3000']);
  });
});
