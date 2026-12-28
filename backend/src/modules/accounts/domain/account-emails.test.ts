import { describe, expect, it } from 'vitest';
import { buildConfirmationEmail, buildPasswordResetEmail } from './account-emails';

const CONFIRM_LINK = 'https://loja.test/confirmar-email?confirmation=1766923200.ab12cd';
const RESET_LINK = 'https://loja.test/redefinir-senha?code=1766923200.ef34ab';

describe('CONTA-02 e CONTA-56: e-mail de confirmação', () => {
  const email = buildConfirmationEmail({ link: CONFIRM_LINK });

  it('tem o assunto da spec', () => {
    expect(email.subject).toBe('Confirme seu e-mail — Embare Pearls');
  });

  it('HTML e texto contêm o link inteiro e o rodapé Embare Pearls', () => {
    expect(email.html).toContain(`href="${CONFIRM_LINK}"`);
    expect(email.text).toContain(CONFIRM_LINK);
    expect(email.html).toMatch(/<p[^>]*>Embare Pearls<\/p>\s*<\/body>/);
    expect(email.text.endsWith('--\nEmbare Pearls')).toBe(true);
  });

  it('está em português', () => {
    expect(email.html).toContain('lang="pt-BR"');
    expect(email.text).toContain('Confirmar e-mail');
  });
});

describe('CONTA-22 e CONTA-56: e-mail de nova senha', () => {
  const email = buildPasswordResetEmail({ link: RESET_LINK });

  it('tem o assunto da spec', () => {
    expect(email.subject).toBe('Criar nova senha — Embare Pearls');
  });

  it('HTML e texto contêm o link inteiro e o rodapé Embare Pearls', () => {
    expect(email.html).toContain(`href="${RESET_LINK}"`);
    expect(email.text).toContain(RESET_LINK);
    expect(email.html).toMatch(/<p[^>]*>Embare Pearls<\/p>\s*<\/body>/);
    expect(email.text.endsWith('--\nEmbare Pearls')).toBe(true);
  });

  it('está em português', () => {
    expect(email.html).toContain('lang="pt-BR"');
    expect(email.text).toContain('Criar nova senha');
  });
});

describe('link com caracteres especiais', () => {
  it('sai escapado no HTML e inteiro no texto', () => {
    const link = 'https://loja.test/redefinir-senha?code=a"b&c<d>';
    const email = buildPasswordResetEmail({ link });
    expect(email.html).toContain('href="https://loja.test/redefinir-senha?code=a&quot;b&amp;c&lt;d&gt;"');
    expect(email.html).not.toContain('code=a"b');
    expect(email.text).toContain(link);
  });

  it('também no e-mail de confirmação', () => {
    const email = buildConfirmationEmail({ link: 'https://loja.test/x?a=1&b=<2>' });
    expect(email.html).toContain('href="https://loja.test/x?a=1&amp;b=&lt;2&gt;"');
  });
});
