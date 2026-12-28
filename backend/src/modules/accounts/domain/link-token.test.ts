import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createLinkToken, hashLinkToken, parseLinkToken } from './link-token';

const ISSUED_AT = new Date('2026-12-28T12:00:00.000Z');
const ISSUED_SECONDS = ISSUED_AT.getTime() / 1000;
const HOUR = 3600;
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const after = (seconds: number) => new Date(ISSUED_AT.getTime() + seconds * 1000);

describe('createLinkToken', () => {
  it('junta a data de emissão em segundos e o valor aleatório', () => {
    expect(createLinkToken('ab12cd', ISSUED_AT)).toBe(`${ISSUED_SECONDS}.ab12cd`);
  });
});

describe('CONTA-09 e CONTA-24: parseLinkToken', () => {
  const token = createLinkToken('ab12cd', ISSUED_AT);

  it('aceita o token dentro do prazo, inclusive no último segundo', () => {
    expect(parseLinkToken(token, after(0), HOUR)).toEqual({ ok: true });
    expect(parseLinkToken(token, after(HOUR), HOUR)).toEqual({ ok: true });
  });

  it('recusa um segundo depois do prazo', () => {
    expect(parseLinkToken(token, after(HOUR + 1), HOUR)).toEqual({ ok: false });
  });

  it('recusa data futura', () => {
    expect(parseLinkToken(token, after(-1), HOUR)).toEqual({ ok: false });
  });

  it('recusa formato errado', () => {
    for (const bad of ['', 'ab12cd', `${ISSUED_SECONDS}.`, `.ab12cd`, `${ISSUED_SECONDS}.ab.cd`, `${ISSUED_SECONDS}.xyz!`]) {
      expect(parseLinkToken(bad, after(1), HOUR)).toEqual({ ok: false });
    }
  });

  it('recusa data não numérica', () => {
    expect(parseLinkToken('abc.ab12cd', after(1), HOUR)).toEqual({ ok: false });
    expect(parseLinkToken(`${ISSUED_SECONDS}.5.ab12cd`, after(1), HOUR)).toEqual({ ok: false });
    expect(parseLinkToken(`-${ISSUED_SECONDS}.ab12cd`, after(1), HOUR)).toEqual({ ok: false });
  });
});

describe('hashLinkToken', () => {
  it('usa a função de hash injetada sobre o token inteiro', () => {
    const token = createLinkToken('ab12cd', ISSUED_AT);
    expect(hashLinkToken(token, sha256)).toBe(sha256(token));
  });

  it('o hash muda quando a data do token é alterada', () => {
    const original = createLinkToken('ab12cd', ISSUED_AT);
    const changed = createLinkToken('ab12cd', after(HOUR));
    expect(hashLinkToken(changed, sha256)).not.toBe(hashLinkToken(original, sha256));
  });
});
