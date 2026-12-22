import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCheckoutStatus } from '@/services/Strapi/Checkout';
import { useCheckoutStatus } from './useCheckoutStatus';

vi.mock('@/services/Strapi/Checkout', () => ({ getCheckoutStatus: vi.fn() }));

const getStatus = vi.mocked(getCheckoutStatus);

const found = (status: string, paymentStatus: string) => ({
  found: true as const,
  status: { orderNumber: 'PED-1', status, paymentStatus, paymentMethod: 'pix' as const, total: 110 },
});
const pending = found('pending_payment', 'unpaid');
const TOKEN = 'Xk3_pQ9-aB7cD2eF4gH6iJ';

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  getStatus.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useCheckoutStatus', () => {
  it('PAY-18 e ASA-21: com pagamento pendente consulta o token a cada 3 segundos', async () => {
    getStatus.mockResolvedValue(pending);
    const { result } = renderHook(() => useCheckoutStatus(TOKEN));

    await flush();
    expect(getStatus).toHaveBeenCalledTimes(1);
    expect(getStatus).toHaveBeenCalledWith(TOKEN);
    await flush(2_999);
    expect(getStatus).toHaveBeenCalledTimes(1);
    await flush(1);
    expect(getStatus).toHaveBeenCalledTimes(2);
    expect(result.current.view).toBe('confirming');
  });

  it('PAY-19: para de consultar quando o pedido e pago', async () => {
    getStatus.mockResolvedValueOnce(pending).mockResolvedValue(found('paid', 'paid'));
    const { result } = renderHook(() => useCheckoutStatus(TOKEN));

    await flush();
    await flush(3_000);
    expect(result.current.view).toBe('confirmed');
    expect(result.current.status?.orderNumber).toBe('PED-1');
    await flush(9_000);
    expect(getStatus).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['payment_failed', 'failed'],
    ['canceled', 'unpaid'],
    ['refunded', 'refunded'],
  ])('PAY-21: status %s para de consultar como nao concluido', async (orderStatus, paymentStatus) => {
    getStatus.mockResolvedValue(found(orderStatus, paymentStatus));
    const { result } = renderHook(() => useCheckoutStatus(TOKEN));

    await flush();
    expect(result.current.view).toBe('not_completed');
    await flush(6_000);
    expect(getStatus).toHaveBeenCalledTimes(1);
  });

  it('PAY-22: depois de 60 segundos pendente esgota o tempo e para', async () => {
    getStatus.mockResolvedValue(pending);
    const { result } = renderHook(() => useCheckoutStatus(TOKEN));

    await flush();
    await flush(57_000);
    expect(result.current.view).toBe('confirming');
    await flush(3_000);
    expect(result.current.view).toBe('timeout');
    const calls = getStatus.mock.calls.length;
    await flush(9_000);
    expect(getStatus).toHaveBeenCalledTimes(calls);
  });

  it('ASA-22: token desconhecido vira nao encontrado', async () => {
    getStatus.mockResolvedValue({ found: false });
    const { result } = renderHook(() => useCheckoutStatus(TOKEN));

    await flush();
    expect(result.current.view).toBe('not_found');
  });

  it('ASA-22: sem token vira nao encontrado sem consultar', async () => {
    const { result } = renderHook(() => useCheckoutStatus(null));

    await flush(3_000);
    expect(result.current.view).toBe('not_found');
    expect(getStatus).not.toHaveBeenCalled();
  });

  it('erro de rede conta como tentativa e a consulta continua', async () => {
    getStatus.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(found('paid', 'paid'));
    const { result } = renderHook(() => useCheckoutStatus(TOKEN));

    await flush();
    expect(result.current.view).toBe('confirming');
    await flush(3_000);
    expect(getStatus).toHaveBeenCalledTimes(2);
    expect(result.current.view).toBe('confirmed');
  });
});
