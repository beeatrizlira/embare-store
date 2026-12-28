import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmailSendError, type EmailMessage } from '../../application/ports';
import { ResendEmailSender } from './resend-email-sender';

const API_KEY = 're_chave_secreta_de_teste';
const MESSAGE: EmailMessage = {
  from: 'Embare Pearls <pedidos@loja.test>',
  to: 'ana@cliente.test',
  subject: 'Pedido PED-1 confirmado — Embare Pearls',
  html: '<p>Oi</p>',
  text: 'Oi',
};

let fetchMock: ReturnType<typeof vi.fn>;

const respond = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const sendFailure = async () => {
  try {
    await new ResendEmailSender(API_KEY).send(MESSAGE);
  } catch (error) {
    return error as EmailSendError;
  }
  throw new Error('o envio deveria ter falhado');
};

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MAIL-06: requisição ao Resend', () => {
  it('faz POST em /emails com a chave, JSON e remetente, destinatário, assunto, HTML e texto', async () => {
    fetchMock.mockResolvedValue(respond(200, { id: 'email_1' }));

    await new ResendEmailSender(API_KEY).send(MESSAGE);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({
      from: 'Embare Pearls <pedidos@loja.test>',
      to: ['ana@cliente.test'],
      subject: 'Pedido PED-1 confirmado — Embare Pearls',
      html: '<p>Oi</p>',
      text: 'Oi',
    });
  });

  it('MAIL-14: usa o limite de 10 s', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValue(respond(200, { id: 'email_1' }));

    await new ResendEmailSender(API_KEY).send(MESSAGE);

    expect(timeout).toHaveBeenCalledWith(10_000);
    expect(fetchMock.mock.calls[0][1].signal).toBe(timeout.mock.results[0].value);
  });
});

describe('MAIL-14: falhas', () => {
  it('resposta de erro lança EmailSendError com o status HTTP', async () => {
    fetchMock.mockResolvedValue(respond(422, { name: 'validation_error', message: 'Invalid `to` field.' }));

    const error = await sendFailure();

    expect(error).toBeInstanceOf(EmailSendError);
    expect(error.httpStatus).toBe(422);
  });

  it('timeout lança EmailSendError sem status', async () => {
    fetchMock.mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));

    const error = await sendFailure();

    expect(error).toBeInstanceOf(EmailSendError);
    expect(error.httpStatus).toBeNull();
  });

  it('falha de rede lança EmailSendError sem status', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    const error = await sendFailure();

    expect(error).toBeInstanceOf(EmailSendError);
    expect(error.httpStatus).toBeNull();
  });
});

describe('MAIL-23: a chave nunca aparece no erro', () => {
  it.each([
    ['resposta de erro', () => fetchMock.mockResolvedValue(respond(401, { message: `API key ${API_KEY} is invalid` }))],
    ['falha de rede', () => fetchMock.mockRejectedValue(new TypeError(`fetch failed ${API_KEY}`))],
  ])('%s', async (_case, arrange) => {
    arrange();

    const error = await sendFailure();

    expect(error.message).not.toContain(API_KEY);
    expect(String(error.stack)).not.toContain(API_KEY);
    expect((error as Error & { cause?: unknown }).cause).toBeUndefined();
  });
});
