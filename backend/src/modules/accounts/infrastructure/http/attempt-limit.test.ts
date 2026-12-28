import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ATTEMPT_LIMIT, attemptKey, createAttemptLimiter } from './attempt-limit';

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const ROUTE = '/api/conta/entrar';

describe('attemptKey', () => {
  it('conta o e-mail sem diferenciar maiúsculas nem espaços em volta, guardando só o hash', () => {
    const key = attemptKey(ROUTE, 'email', { body: { email: '  Ana@Exemplo.COM ' } });

    expect(key).toBe(`${ROUTE}|email|${sha256('ana@exemplo.com')}`);
    expect(attemptKey(ROUTE, 'email', { body: { email: 'ana@exemplo.com' } })).toBe(key);
  });

  it('conta o token do link pelo hash SHA-256 do valor enviado', () => {
    expect(attemptKey('/api/conta/confirmar', 'confirmation', { body: { confirmation: '123.abc' } })).toBe(
      `/api/conta/confirmar|confirmation|${sha256('123.abc')}`,
    );
    expect(attemptKey('/api/conta/nova-senha', 'code', { body: { code: '456.def' } })).toBe(`/api/conta/nova-senha|code|${sha256('456.def')}`);
  });

  it('conta a conta logada pelo id', () => {
    expect(attemptKey('/api/conta/excluir', 'user', { body: {}, userId: 42 })).toBe(`/api/conta/excluir|user|${sha256('42')}`);
  });

  it('separa rotas diferentes com o mesmo valor', () => {
    const body = { email: 'ana@exemplo.com' };

    expect(attemptKey('/api/conta/entrar', 'email', { body })).not.toBe(attemptKey('/api/conta/esqueci-senha', 'email', { body }));
  });

  it('sem valor (ausente, vazio, só espaços ou fora do tipo) não gera chave', () => {
    for (const body of [undefined, null, 'texto', {}, { email: '' }, { email: '   ' }, { email: 12 }, { email: ['a@b.com'] }]) {
      expect(attemptKey(ROUTE, 'email', { body })).toBeNull();
    }
    expect(attemptKey('/api/conta/excluir', 'user', { body: {} })).toBeNull();
    expect(attemptKey('/api/conta/excluir', 'user', { body: {}, userId: '' })).toBeNull();
  });
});

describe('createAttemptLimiter', () => {
  it('libera 5 tentativas a cada 5 minutos por chave', () => {
    expect(ATTEMPT_LIMIT).toEqual({ max: 5, windowMs: 5 * 60_000 });
  });

  it('recusa a tentativa além do máximo, só para aquela chave', () => {
    const limiter = createAttemptLimiter({ max: 2, windowMs: 1000, now: () => 0 });

    expect([limiter.allow('a'), limiter.allow('a'), limiter.allow('a')]).toEqual([true, true, false]);
    expect(limiter.allow('b')).toBe(true);
  });

  it('volta a liberar quando a janela termina', () => {
    let now = 0;
    const limiter = createAttemptLimiter({ max: 1, windowMs: 1000, now: () => now });
    limiter.allow('a');

    now = 999;
    expect(limiter.allow('a')).toBe(false);
    now = 1000;
    expect(limiter.allow('a')).toBe(true);
  });

  it('reset apaga todas as contagens', () => {
    const limiter = createAttemptLimiter({ max: 1, windowMs: 1000, now: () => 0 });
    limiter.allow('a');

    limiter.reset();

    expect(limiter.allow('a')).toBe(true);
  });

  it('no teto de chaves vencidas sai primeiro a vencida', () => {
    let now = 0;
    const limiter = createAttemptLimiter({ max: 1, windowMs: 1000, maxKeys: 2, now: () => now });
    limiter.allow('velha');
    now = 600;
    limiter.allow('ativa');
    now = 1100;
    limiter.allow('nova');

    expect(limiter.size()).toBe(2);
    expect(limiter.allow('ativa')).toBe(false);
  });

  it('no teto sem nenhuma vencida descarta a mais antiga e não passa do teto', () => {
    const limiter = createAttemptLimiter({ max: 1, windowMs: 1000, maxKeys: 2, now: () => 0 });
    limiter.allow('a');
    limiter.allow('b');
    limiter.allow('c');

    expect(limiter.size()).toBe(2);
    expect(limiter.allow('b')).toBe(false);
    expect(limiter.allow('c')).toBe(false);
  });
});
