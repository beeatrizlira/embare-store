const ASAAS_HOST = 'asaas.com';

export interface AsaasRefundStub {
  status: string;
  value: number;
}

export interface AsaasPaymentStub {
  status: string;
  value: number;
  refunds?: AsaasRefundStub[];
  deleted?: boolean;
}

export interface AsaasCheckoutBody {
  billingTypes: string[];
  chargeTypes: string[];
  minutesToExpire: number;
  installment?: { maxInstallmentCount: number };
  externalReference: string;
  callback: { successUrl: string; expiredUrl: string; cancelUrl: string };
  items: Array<{ name: string; quantity: number; value: number }>;
  customerData: Record<string, string>;
}

interface PaymentList {
  data: AsaasPaymentStub[];
  hasMore: boolean;
}

export function installAsaasStub() {
  const realFetch = globalThis.fetch;
  const checkouts: AsaasCheckoutBody[] = [];
  const createdIds: string[] = [];
  const paymentQueries: string[] = [];
  const payments = new Map<string, PaymentList>();
  const customers: Array<{ id: string; cpf: string; checkoutId: string; payments: AsaasPaymentStub[] }> = [];
  let checkoutFailure: number | null = null;
  let paymentsFailure: number | null = null;
  let counter = 0;

  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (!url.hostname.endsWith(ASAAS_HOST)) return realFetch(input, init);

    const method = (init?.method ?? 'GET').toUpperCase();

    if (method === 'POST' && url.pathname === '/v3/checkouts') {
      checkouts.push(JSON.parse(String(init?.body)));
      if (checkoutFailure === 400) {
        return respond({ errors: [{ code: 'invalid_phoneNumber', description: 'O campo phoneNumber é inválido.' }] }, 400);
      }
      if (checkoutFailure !== null) return respond({ errors: [] }, checkoutFailure);
      counter += 1;
      const id = `chk_test_${counter}_${Math.random().toString(36).slice(2, 8)}`;
      createdIds.push(id);
      return respond({ id, link: `https://sandbox.asaas.com/checkoutSession/show?id=${id}`, status: 'ACTIVE' });
    }

    const paymentList = (data: AsaasPaymentStub[], hasMore: boolean, extra: Record<string, unknown>) =>
      respond({
        object: 'list',
        hasMore,
        totalCount: data.length,
        limit: 100,
        offset: 0,
        data: data.map((payment, index) => ({
          object: 'payment',
          id: `pay_${String(extra.customer ?? '')}${index + 1}`,
          deleted: false,
          refunds: null,
          ...extra,
          ...payment,
        })),
      });

    if (method === 'GET' && url.pathname === '/v3/customers') {
      if (paymentsFailure !== null) return respond({ errors: [] }, paymentsFailure);
      const cpf = (url.searchParams.get('cpfCnpj') ?? '').replace(/\D/g, '');
      const data = customers
        .filter((customer) => customer.cpf === cpf)
        .map((customer) => ({ object: 'customer', id: customer.id, cpfCnpj: customer.cpf, deleted: false }));
      return respond({ object: 'list', hasMore: false, totalCount: data.length, limit: 100, offset: 0, data });
    }

    if (method === 'GET' && url.pathname === '/v3/payments') {
      if (paymentsFailure !== null) return respond({ errors: [] }, paymentsFailure);
      const customerId = url.searchParams.get('customer');
      if (customerId !== null) {
        const customer = customers.find((candidate) => candidate.id === customerId);
        return paymentList(customer?.payments ?? [], false, {
          customer: customerId,
          checkoutSession: customer?.checkoutId,
          installment: customer ? `ins_${customer.id}` : undefined,
        });
      }
      const checkoutId = url.searchParams.get('checkoutSession') ?? '';
      paymentQueries.push(checkoutId);
      const list = payments.get(checkoutId) ?? { data: [], hasMore: false };
      return paymentList(list.data, list.hasMore, { checkoutSession: checkoutId });
    }

    return respond({ errors: [{ code: 'not_found' }] }, 404);
  };

  return {
    checkouts,
    createdIds,
    paymentQueries,
    failCheckouts(status: number | null) {
      checkoutFailure = status;
    },
    failPayments(status: number | null) {
      paymentsFailure = status;
    },
    setPayments(checkoutId: string, data: AsaasPaymentStub[], options: { hasMore?: boolean } = {}) {
      payments.set(checkoutId, { data, hasMore: options.hasMore ?? false });
    },
    setInstallmentPayments(checkoutId: string, data: AsaasPaymentStub[], cpf = '12345678909') {
      customers.push({ id: `cus_${customers.length + 1}_${checkoutId}`, cpf, checkoutId, payments: data });
    },
    reset() {
      checkouts.length = 0;
      createdIds.length = 0;
      paymentQueries.length = 0;
      payments.clear();
      customers.length = 0;
      checkoutFailure = null;
      paymentsFailure = null;
    },
  };
}
