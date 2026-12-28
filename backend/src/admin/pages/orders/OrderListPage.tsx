import * as React from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { Layouts, Page, Pagination, useFetchClient } from '@strapi/strapi/admin';
import {
  Badge,
  Box,
  Button,
  Checkbox,
  Field,
  Flex,
  Link,
  SingleSelect,
  SingleSelectOption,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
  Typography,
} from '@strapi/design-system';
import {
  EMPTY_LIST_MESSAGE,
  REVIEW_BADGE,
  STATUS_OPTIONS,
  customerNameOf,
  errorMessageOf,
  formatCurrency,
  formatDateTime,
  paymentMethodLabel,
  statusLabel,
} from './format';
import { apiQueryOf, filtersFromSearch, searchWith } from './list-query';
import type { OrderListResponse } from './types';

const ALL_STATUSES = 'all';
const COLUMNS = ['Número', 'Data', 'Cliente', 'Total', 'Pagamento', 'Status', 'Revisão'];

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; response: OrderListResponse };

const OrderListPage = () => {
  const { get } = useFetchClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.toString();
  const filters = React.useMemo(() => filtersFromSearch(search), [search]);
  const [state, setState] = React.useState<ListState>({ kind: 'loading' });
  const [query, setQuery] = React.useState(filters.q);

  React.useEffect(() => {
    setQuery(filters.q);
  }, [filters.q]);

  React.useEffect(() => {
    const controller = new AbortController();
    setState({ kind: 'loading' });
    get<OrderListResponse>(`/pedidos-admin/orders?${apiQueryOf(filters)}`, { signal: controller.signal })
      .then(({ data }) => setState({ kind: 'ready', response: data }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ kind: 'error', message: errorMessageOf(error) });
      });
    return () => controller.abort();
  }, [get, filters]);

  const change = (next: Parameters<typeof searchWith>[1]) => setSearchParams(searchWith(search, next));

  const onSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    change({ q: query });
  };

  return (
    <Page.Main>
      <Page.Title>Pedidos</Page.Title>
      <Layouts.Header
        title="Pedidos"
        subtitle={state.kind === 'ready' ? `${state.response.meta.pagination.total} pedido(s)` : undefined}
      />
      <Layouts.Content>
        <Flex direction="column" alignItems="stretch" gap={4}>
          <Box background="neutral0" hasRadius shadow="tableShadow" padding={4}>
            <Flex gap={4} alignItems="flex-end" wrap="wrap">
              <Box minWidth="220px">
                <Field.Root name="status" id="filtro-status">
                  <Field.Label>Status</Field.Label>
                  <SingleSelect
                    value={filters.status ?? ALL_STATUSES}
                    onChange={(value) => change({ status: value === ALL_STATUSES ? null : (String(value) as never) })}
                  >
                    <SingleSelectOption value={ALL_STATUSES}>Todos</SingleSelectOption>
                    {STATUS_OPTIONS.map((option) => (
                      <SingleSelectOption key={option.value} value={option.value}>
                        {option.label}
                      </SingleSelectOption>
                    ))}
                  </SingleSelect>
                </Field.Root>
              </Box>
              <form onSubmit={onSearch} role="search">
                <Flex gap={2} alignItems="flex-end">
                  <Box minWidth="280px">
                    <Field.Root name="q" id="busca-pedidos" hint="Número do pedido, nome ou e-mail da cliente">
                      <Field.Label>Buscar</Field.Label>
                      <Field.Input
                        type="search"
                        value={query}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) => setQuery(event.target.value)}
                      />
                      <Field.Hint />
                    </Field.Root>
                  </Box>
                  <Button type="submit" variant="secondary" size="L">
                    Buscar
                  </Button>
                </Flex>
              </form>
              <Box paddingBottom={2}>
                <Checkbox
                  checked={filters.needsReview}
                  onCheckedChange={(checked) => change({ needsReview: checked === true })}
                >
                  Só os que precisam de revisão
                </Checkbox>
              </Box>
            </Flex>
          </Box>

          {state.kind === 'loading' && <Page.Loading />}
          {state.kind === 'error' && <Page.Error content={state.message} />}
          {state.kind === 'ready' && state.response.data.length === 0 && (
            <Box background="neutral0" hasRadius shadow="tableShadow" padding={8}>
              <Typography textAlign="center" tag="p">
                {EMPTY_LIST_MESSAGE}
              </Typography>
            </Box>
          )}
          {state.kind === 'ready' && state.response.data.length > 0 && (
            <>
              <Table colCount={COLUMNS.length} rowCount={state.response.data.length + 1}>
                <Thead>
                  <Tr>
                    {COLUMNS.map((column) => (
                      <Th key={column}>
                        <Typography variant="sigma">{column}</Typography>
                      </Th>
                    ))}
                  </Tr>
                </Thead>
                <Tbody>
                  {state.response.data.map((order) => (
                    <Tr key={order.id}>
                      <Td>
                        <Link tag={RouterLink} to={String(order.id)}>
                          {order.orderNumber}
                        </Link>
                      </Td>
                      <Td>
                        <Typography>{formatDateTime(order.createdAt)}</Typography>
                      </Td>
                      <Td>
                        <Flex direction="column" alignItems="flex-start">
                          <Typography>{customerNameOf(order.customerName)}</Typography>
                          <Typography variant="pi" textColor="neutral600">
                            {order.customerEmail}
                          </Typography>
                        </Flex>
                      </Td>
                      <Td>
                        <Typography>{formatCurrency(order.total)}</Typography>
                      </Td>
                      <Td>
                        <Typography>{paymentMethodLabel(order.paymentMethod)}</Typography>
                      </Td>
                      <Td>
                        <Typography>{statusLabel(order.status)}</Typography>
                      </Td>
                      <Td>
                        {order.needsReview ? <Badge variant="warning">{REVIEW_BADGE}</Badge> : null}
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
              <Pagination.Root
                pageCount={state.response.meta.pagination.pageCount}
                total={state.response.meta.pagination.total}
                defaultPageSize={state.response.meta.pagination.pageSize}
              >
                <Pagination.Links />
              </Pagination.Root>
            </>
          )}
        </Flex>
      </Layouts.Content>
    </Page.Main>
  );
};

export { OrderListPage };
