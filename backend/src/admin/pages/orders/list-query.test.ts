import { describe, expect, it } from 'vitest';
import { PAGE_SIZE, apiQueryOf, filtersFromSearch, searchWith } from './list-query';

describe('filtros da lista pela URL', () => {
  it('sem parâmetros: todos os status, sem filtro de revisão, sem busca, página 1', () => {
    expect(filtersFromSearch('')).toEqual({ status: null, needsReview: false, q: '', page: 1 });
  });

  it('lê status, revisão, busca e página', () => {
    expect(filtersFromSearch('?status=shipped&needsReview=true&q=%20joana%20&page=3')).toEqual({
      status: 'shipped',
      needsReview: true,
      q: 'joana',
      page: 3,
    });
  });

  it('ignora status desconhecido e página inválida', () => {
    expect(filtersFromSearch('status=pago&page=-2')).toMatchObject({ status: null, page: 1 });
    expect(filtersFromSearch('status=toString&page=abc')).toMatchObject({ status: null, page: 1 });
  });
});

describe('consulta à API', () => {
  it('PED-03/PED-05/PED-06/PED-07: envia só os filtros usados, a página e o tamanho', () => {
    expect(apiQueryOf({ status: 'paid', needsReview: true, q: 'PED-1', page: 2 })).toBe(
      `status=paid&needsReview=true&q=PED-1&page=2&pageSize=${PAGE_SIZE}`,
    );
    expect(apiQueryOf({ status: null, needsReview: false, q: '', page: 1 })).toBe(`page=1&pageSize=${PAGE_SIZE}`);
  });
});

describe('mudança de filtro', () => {
  it('troca o filtro e volta para a página 1', () => {
    expect(searchWith('status=paid&page=4', { status: 'shipped' })).toBe('status=shipped');
  });

  it('remove o filtro quando volta para "Todos" ou desmarca a revisão', () => {
    expect(searchWith('status=paid&needsReview=true&q=ana', { status: null, needsReview: false })).toBe('q=ana');
  });

  it('busca vazia some da URL e busca com espaços é aparada', () => {
    expect(searchWith('q=ana&page=2', { q: '   ' })).toBe('');
    expect(searchWith('', { q: '  ana  ' })).toBe('q=ana');
  });

  it('mantém parâmetros de que não trata', () => {
    expect(searchWith('pageSize=20&page=2', { needsReview: true })).toBe('pageSize=20&needsReview=true');
  });
});
