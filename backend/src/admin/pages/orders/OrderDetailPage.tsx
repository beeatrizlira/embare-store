import * as React from 'react';
import { useParams } from 'react-router-dom';
import {
  BackButton,
  ConfirmDialog,
  Layouts,
  Page,
  useFetchClient,
  useNotification,
  useRBAC,
} from '@strapi/strapi/admin';
import {
  Alert,
  Box,
  Button,
  Dialog,
  Field,
  Flex,
  Grid,
  Link,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
  Typography,
} from '@strapi/design-system';
import { CANCEL_CONFIRMATION, CANCEL_CONFIRM_LABEL, actionButtons, type ActionButton } from './actions';
import {
  REVIEW_BADGE,
  customerNameOf,
  errorMessageOf,
  formatCurrency,
  formatDateTime,
  formatDeadline,
  refundHintFor,
  reviewReasonOf,
  paymentMethodLabel,
  paymentStatusLabel,
  statusLabel,
} from './format';
import { UPDATE_ORDERS } from './permissions';
import type { OrderDetail, OrderDetailResponse } from './types';

const ITEM_COLUMNS = ['Produto', 'Quantidade', 'Preço', 'Total'];

type DetailState = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; order: OrderDetail };
type LabelResult = { kind: 'success'; url: string | null } | { kind: 'error'; message: string } | null;

const httpStatusOf = (error: unknown): number | undefined =>
  (error as { response?: { data?: { error?: { status?: number } } } } | null)?.response?.data?.error?.status;

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <Box background="neutral0" hasRadius shadow="tableShadow" padding={6} tag="section" aria-label={title}>
    <Flex direction="column" alignItems="stretch" gap={3}>
      <Typography variant="delta" tag="h2">
        {title}
      </Typography>
      {children}
    </Flex>
  </Box>
);

const NOTICE_COLORS = {
  warning: { background: 'warning100', borderColor: 'warning200', textColor: 'warning700' },
  success: { background: 'success100', borderColor: 'success200', textColor: 'success700' },
} as const;

const Notice = ({ tone, title, children }: { tone: keyof typeof NOTICE_COLORS; title: string; children: React.ReactNode }) => (
  <Box
    background={NOTICE_COLORS[tone].background}
    borderColor={NOTICE_COLORS[tone].borderColor}
    borderStyle="solid"
    borderWidth="1px"
    hasRadius
    padding={5}
    role={tone === 'warning' ? 'alert' : 'status'}
  >
    <Flex direction="column" alignItems="flex-start" gap={1}>
      <Typography fontWeight="bold" textColor={NOTICE_COLORS[tone].textColor}>
        {title}
      </Typography>
      <Typography style={{ whiteSpace: 'pre-line' }}>{children}</Typography>
    </Flex>
  </Box>
);

const Row = ({ label, children, strong = false }: { label: string; children: React.ReactNode; strong?: boolean }) => (
  <Flex justifyContent="space-between" gap={4}>
    <Typography textColor="neutral600">{label}</Typography>
    <Typography fontWeight={strong ? 'bold' : undefined}>{children}</Typography>
  </Flex>
);

const ShipDialog = ({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (trackingCode: string) => Promise<string | null>;
}) => {
  const [open, setOpen] = React.useState(false);
  const [code, setCode] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fieldError = await onSubmit(code);
    if (fieldError) {
      setError(fieldError);
      inputRef.current?.focus();
      return;
    }
    setOpen(false);
    setCode('');
    setError(null);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <Dialog.Trigger>
        <Button disabled={busy}>Marcar como enviado</Button>
      </Dialog.Trigger>
      <Dialog.Content>
        <form onSubmit={submit}>
          <Dialog.Header>Marcar como enviado</Dialog.Header>
          <Dialog.Body>
            <Box width="100%">
              <Field.Root name="trackingCode" id="codigo-rastreio" error={error ?? undefined} required>
                <Field.Label>Código de rastreio</Field.Label>
                <Field.Input
                  ref={inputRef}
                  value={code}
                  maxLength={64}
                  autoComplete="off"
                  onChange={(event: React.ChangeEvent<HTMLInputElement>) => setCode(event.target.value)}
                />
                <Field.Error />
              </Field.Root>
            </Box>
          </Dialog.Body>
          <Dialog.Footer>
            <Dialog.Cancel>
              <Button variant="tertiary" type="button" fullWidth>
                Voltar
              </Button>
            </Dialog.Cancel>
            <Button type="submit" loading={busy} fullWidth>
              Marcar como enviado
            </Button>
          </Dialog.Footer>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
};

const OrderDetailPage = () => {
  const { id = '' } = useParams<{ id: string }>();
  const { get, post } = useFetchClient();
  const { toggleNotification } = useNotification();
  const {
    allowedActions: { canUpdate },
  } = useRBAC(UPDATE_ORDERS as Parameters<typeof useRBAC>[0]);
  const [state, setState] = React.useState<DetailState>({ kind: 'loading' });
  const [busy, setBusy] = React.useState(false);
  const [labelResult, setLabelResult] = React.useState<LabelResult>(null);
  const [completedActions, setCompletedActions] = React.useState(0);
  const headerRef = React.useRef<HTMLDivElement>(null);

  const load = React.useCallback(async () => {
    try {
      const { data } = await get<OrderDetailResponse>(`/pedidos-admin/orders/${encodeURIComponent(id)}`);
      setState({ kind: 'ready', order: data.data });
    } catch (error) {
      setState({ kind: 'error', message: errorMessageOf(error) });
    }
  }, [get, id]);

  React.useEffect(() => {
    setState({ kind: 'loading' });
    load();
  }, [load]);

  React.useEffect(() => {
    if (completedActions === 0) return;
    const timer = window.setTimeout(() => {
      const title = headerRef.current?.querySelector<HTMLElement>('h1');
      if (!title) return;
      title.tabIndex = -1;
      title.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [completedActions]);

  const run = async (button: ActionButton, body?: Record<string, unknown>): Promise<string | null> => {
    setBusy(true);
    if (button.action === 'generateLabel') setLabelResult(null);
    try {
      const { data } = await post<OrderDetailResponse>(
        `/pedidos-admin/orders/${encodeURIComponent(id)}/${button.path}`,
        body ?? {},
      );
      setState({ kind: 'ready', order: data.data });
      if (button.action === 'generateLabel') setLabelResult({ kind: 'success', url: data.data.shipping.labelUrl });
      toggleNotification({ type: 'success', message: button.successMessage });
      setCompletedActions((count) => count + 1);
      return null;
    } catch (error) {
      const message = errorMessageOf(error);
      if (button.needsTrackingCode && httpStatusOf(error) === 400) return message;
      if (button.action === 'generateLabel') setLabelResult({ kind: 'error', message });
      toggleNotification({ type: 'danger', message });
      await load();
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (state.kind === 'loading') return <Page.Loading />;
  if (state.kind === 'error') return <Page.Error content={state.message} />;

  const { order } = state;
  const buttons = canUpdate ? actionButtons(order.actions) : [];
  const refundHint = refundHintFor(order.status);

  return (
    <Page.Main>
      <Page.Title>{`Pedido ${order.orderNumber}`}</Page.Title>
      <div ref={headerRef}>
        <Layouts.Header
          navigationAction={<BackButton fallback=".." />}
          title={`Pedido ${order.orderNumber}`}
          subtitle={`${statusLabel(order.status)} · criado em ${formatDateTime(order.dates.createdAt)}`}
        />
      </div>
      <Layouts.Content>
        <Flex direction="column" alignItems="stretch" gap={4}>
          {order.review.needed && (
            <Notice tone="warning" title={REVIEW_BADGE}>
              {reviewReasonOf(order.review.reason)}
            </Notice>
          )}
          {!order.review.needed && order.review.reviewedAt && (
            <Notice tone="success" title="Revisado">
              {`Revisado em ${formatDateTime(order.review.reviewedAt)}${order.review.reviewedBy ? ` por ${order.review.reviewedBy}` : ''}.`}
            </Notice>
          )}
          {labelResult?.kind === 'success' && (
            <Alert variant="success" title="Etiqueta gerada." closeLabel="Fechar aviso" onClose={() => setLabelResult(null)}>
              {labelResult.url ? (
                <Link href={labelResult.url} isExternal>
                  Abrir etiqueta
                </Link>
              ) : (
                'O link aparece em Entrega.'
              )}
            </Alert>
          )}
          {labelResult?.kind === 'error' && (
            <Alert variant="danger" title="Não foi possível gerar a etiqueta" closeLabel="Fechar aviso" onClose={() => setLabelResult(null)}>
              {labelResult.message}
            </Alert>
          )}

          {buttons.length > 0 && (
            <Box background="neutral0" hasRadius shadow="tableShadow" padding={4} tag="section" aria-label="Ações">
              <Flex gap={2} wrap="wrap">
                {buttons.map((button) => {
                  if (button.needsTrackingCode) {
                    return (
                      <ShipDialog
                        key={button.action}
                        busy={busy}
                        onSubmit={(trackingCode) => run(button, { trackingCode })}
                      />
                    );
                  }
                  if (button.needsConfirmation) {
                    return (
                      <Dialog.Root key={button.action}>
                        <Dialog.Trigger>
                          <Button variant={button.variant} disabled={busy}>
                            {button.label}
                          </Button>
                        </Dialog.Trigger>
                        <ConfirmDialog
                          title={button.label}
                          endAction={
                            <Dialog.Action>
                              <Button fullWidth variant={button.variant} onClick={() => run(button)}>
                                {CANCEL_CONFIRM_LABEL}
                              </Button>
                            </Dialog.Action>
                          }
                          startAction={
                            <Dialog.Cancel>
                              <Button variant="tertiary" fullWidth>
                                Voltar
                              </Button>
                            </Dialog.Cancel>
                          }
                        >
                          {CANCEL_CONFIRMATION}
                        </ConfirmDialog>
                      </Dialog.Root>
                    );
                  }
                  return (
                    <Button
                      key={button.action}
                      variant={button.variant}
                      loading={busy && button.action === 'generateLabel'}
                      disabled={busy}
                      onClick={() => run(button)}
                    >
                      {button.label}
                    </Button>
                  );
                })}
              </Flex>
            </Box>
          )}
          {refundHint && (
            <Typography textColor="neutral600" tag="p">
              {refundHint}
            </Typography>
          )}

          <Grid.Root gap={4}>
            <Grid.Item col={6} s={12} direction="column" alignItems="stretch">
              <Section title="Cliente">
                <Row label="Nome">{customerNameOf(order.customer.name)}</Row>
                <Row label="E-mail">{order.customer.email}</Row>
              </Section>
            </Grid.Item>
            <Grid.Item col={6} s={12} direction="column" alignItems="stretch">
              <Section title="Pagamento">
                <Row label="Forma">{paymentMethodLabel(order.paymentMethod)}</Row>
                <Row label="Situação">{paymentStatusLabel(order.paymentStatus)}</Row>
                <Row label="Status do pedido">{statusLabel(order.status)}</Row>
              </Section>
            </Grid.Item>
          </Grid.Root>

          <Section title="Itens">
            <Table colCount={ITEM_COLUMNS.length} rowCount={order.items.length + 1}>
              <Thead>
                <Tr>
                  {ITEM_COLUMNS.map((column) => (
                    <Th key={column}>
                      <Typography variant="sigma">{column}</Typography>
                    </Th>
                  ))}
                </Tr>
              </Thead>
              <Tbody>
                {order.items.map((item, index) => (
                  <Tr key={`${item.productName}-${index}`}>
                    <Td>
                      <Flex direction="column" alignItems="flex-start">
                        <Typography>{item.productName}</Typography>
                        {item.variantDescription && (
                          <Typography variant="pi" textColor="neutral600">
                            {item.variantDescription}
                          </Typography>
                        )}
                      </Flex>
                    </Td>
                    <Td>
                      <Typography>{item.quantity}</Typography>
                    </Td>
                    <Td>
                      <Typography>{formatCurrency(item.unitPrice)}</Typography>
                    </Td>
                    <Td>
                      <Typography>{formatCurrency(item.lineTotal)}</Typography>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Section>

          <Grid.Root gap={4}>
            <Grid.Item col={6} s={12} direction="column" alignItems="stretch">
              <Section title="Valores">
                <Row label="Subtotal">{formatCurrency(order.totals.subtotal)}</Row>
                <Row label={order.totals.couponCode ? `Cupom ${order.totals.couponCode}` : 'Cupom'}>
                  {order.totals.couponDiscount > 0 ? `− ${formatCurrency(order.totals.couponDiscount)}` : '—'}
                </Row>
                <Row label="Desconto Pix">
                  {order.totals.pixDiscount > 0 ? `− ${formatCurrency(order.totals.pixDiscount)}` : '—'}
                </Row>
                <Row label="Frete">{formatCurrency(order.totals.shipping)}</Row>
                <Row label="Total" strong>
                  {formatCurrency(order.totals.total)}
                </Row>
              </Section>
            </Grid.Item>
            <Grid.Item col={6} s={12} direction="column" alignItems="stretch">
              <Section title="Datas">
                <Row label="Criado em">{formatDateTime(order.dates.createdAt)}</Row>
                <Row label="Pago em">{formatDateTime(order.dates.paidAt)}</Row>
                <Row label="Cancelado em">{formatDateTime(order.dates.canceledAt)}</Row>
              </Section>
            </Grid.Item>
          </Grid.Root>

          <Grid.Root gap={4}>
            <Grid.Item col={6} s={12} direction="column" alignItems="stretch">
              <Section title="Entrega">
                <Row label="Serviço">{order.shipping.service ?? '—'}</Row>
                <Row label="Transportadora">{order.shipping.carrier ?? '—'}</Row>
                <Row label="Prazo">{formatDeadline(order.shipping.deadlineDays)}</Row>
                <Row label="Código de rastreio">{order.shipping.trackingCode ?? '—'}</Row>
                <Row label="Etiqueta">
                  {order.shipping.labelUrl ? (
                    <Link href={order.shipping.labelUrl} isExternal>
                      Abrir etiqueta
                    </Link>
                  ) : (
                    'Ainda não gerada'
                  )}
                </Row>
              </Section>
            </Grid.Item>
            <Grid.Item col={6} s={12} direction="column" alignItems="stretch">
              <Section title="Endereço de entrega">
                {order.addressLines.length > 0 ? (
                  <address style={{ fontStyle: 'normal' }}>
                    {order.addressLines.map((line) => (
                      <Typography key={line} tag="p">
                        {line}
                      </Typography>
                    ))}
                  </address>
                ) : (
                  <Typography>Endereço não informado.</Typography>
                )}
              </Section>
            </Grid.Item>
          </Grid.Root>
        </Flex>
      </Layouts.Content>
    </Page.Main>
  );
};

export { OrderDetailPage };
