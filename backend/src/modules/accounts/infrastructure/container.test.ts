import { describe, expect, it, vi } from 'vitest';
import { ResendEmailSender } from '../../order-emails/infrastructure/resend/resend-email-sender';
import { EmailDisabledError } from '../application/ports';
import { DisabledEmailSender, accountEmailSender, accountEmailWarnings, readAccountsConfig } from './container';
import { NodeSecrets } from './node-secrets';
import { StrapiSessionTokens } from './strapi/session-tokens';

const FULL = {
  RESEND_API_KEY: 're_chave',
  EMAIL_FROM: 'Embare Pearls <conta@loja.test>',
  STORE_PUBLIC_URL: 'https://loja.test//',
};

describe('CONTA-52: avisos dos e-mails de conta na inicialização', () => {
  it('configuração completa não gera aviso', () => {
    expect(accountEmailWarnings(FULL)).toEqual([]);
  });

  it('sem a chave do Resend avisa que os e-mails de conta estão desligados', () => {
    expect(accountEmailWarnings({ ...FULL, RESEND_API_KEY: '' })).toEqual(['[email] e-mails de conta desligados: falta RESEND_API_KEY']);
  });

  it('sem o remetente avisa que os e-mails de conta estão desligados', () => {
    expect(accountEmailWarnings({ ...FULL, EMAIL_FROM: '  ' })).toEqual(['[email] e-mails de conta desligados: falta EMAIL_FROM']);
  });

  it('sem os dois avisa as duas variáveis', () => {
    expect(accountEmailWarnings({})).toEqual([
      '[email] e-mails de conta desligados: falta RESEND_API_KEY',
      '[email] e-mails de conta desligados: falta EMAIL_FROM',
    ]);
  });
});

describe('CONTA-52: escolha do envio', () => {
  it('com a configuração envia pelo Resend', () => {
    expect(accountEmailSender(FULL)).toBeInstanceOf(ResendEmailSender);
  });

  it('sem chave ou sem remetente o envio fica desligado e não chama o Resend', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    for (const env of [{ ...FULL, RESEND_API_KEY: '' }, { ...FULL, EMAIL_FROM: '' }]) {
      const sender = accountEmailSender(env);
      expect(sender).toBeInstanceOf(DisabledEmailSender);
      await expect(sender.send({ from: 'x', to: 'ana@cliente.test', subject: 's', html: 'h', text: 't' })).rejects.toBeInstanceOf(EmailDisabledError);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('lê o remetente e a URL da loja sem a barra final', () => {
    expect(readAccountsConfig(FULL)).toEqual({ emailFrom: 'Embare Pearls <conta@loja.test>', storePublicUrl: 'https://loja.test' });
  });
});

describe('segredos e sessão', () => {
  it('gera hex aleatório do tamanho pedido e SHA-256 em hex', () => {
    const secrets = new NodeSecrets();

    expect(secrets.randomHex(32)).toMatch(/^[0-9a-f]{64}$/);
    expect(secrets.randomHex(32)).not.toBe(secrets.randomHex(32));
    expect(secrets.sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('emite o JWT do users-permissions com o id da conta', () => {
    const issue = vi.fn(() => 'jwt-assinado');
    const strapi = { plugin: () => ({ service: (name: string) => (name === 'jwt' ? { issue } : null) }) };

    expect(new StrapiSessionTokens(strapi as never).issue(42)).toBe('jwt-assinado');
    expect(issue).toHaveBeenCalledWith({ id: 42 });
  });
});
