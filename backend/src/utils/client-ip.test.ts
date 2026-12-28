import { describe, expect, it } from 'vitest';
import { CLIENT_IP_HEADER, PROXY_SECRET_HEADER, clientIp } from './client-ip';

const SECRET = 'segredo-do-next-com-pelo-menos-32-caracteres';
const fromNext = (ip: string) => ({ [PROXY_SECRET_HEADER]: SECRET, [CLIENT_IP_HEADER]: ip });

describe('clientIp', () => {
  it('usa o IP da cliente enviado pelo servidor do Next com o segredo certo', () => {
    expect(clientIp(fromNext('203.0.113.7'), '10.0.0.1', SECRET)).toBe('203.0.113.7');
    expect(clientIp(fromNext('2001:db8::1'), '10.0.0.1', SECRET)).toBe('2001:db8::1');
  });

  it('ignora o IP enviado sem segredo, com segredo errado ou com o segredo desligado', () => {
    expect(clientIp({ [CLIENT_IP_HEADER]: '203.0.113.7' }, '10.0.0.1', SECRET)).toBe('10.0.0.1');
    expect(clientIp({ ...fromNext('203.0.113.7'), [PROXY_SECRET_HEADER]: 'outro' }, '10.0.0.1', SECRET)).toBe('10.0.0.1');
    expect(clientIp(fromNext('203.0.113.7'), '10.0.0.1', '')).toBe('10.0.0.1');
    expect(clientIp(fromNext('203.0.113.7'), '10.0.0.1', undefined)).toBe('10.0.0.1');
  });

  it('ignora um valor que não parece IP', () => {
    for (const value of ['', 'abc def', 'x'.repeat(46), '1.2.3.4, 5.6.7.8', '<script>']) {
      expect(clientIp(fromNext(value), '10.0.0.1', SECRET)).toBe('10.0.0.1');
    }
  });
});
