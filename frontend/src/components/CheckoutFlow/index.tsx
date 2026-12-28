'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import styles from './styles.module.scss';
import CustomerDataForm from '@/components/CustomerDataForm';
import AddressForm from '@/components/AddressForm';
import ShippingOptions from '@/components/ShippingOptions';
import PaymentMethodSelector from '@/components/PaymentMethodSelector';
import { pixPreview } from '@/utils/pixPreview';
import { formatCpf, formatPhone, formatZipcode } from '@/utils/checkoutMasks';
import { getAccountProfile } from '@/services/account/client';
import type { AccountProfile } from '@/services/account/profile';
import type {
  CheckoutAddressData,
  CheckoutCustomerData,
  CheckoutFlowState,
  CheckoutFlowSubmitData,
  CheckoutOrderItem,
} from './types';

interface CheckoutFlowProps {
  customerEmail: string;
  subtotal: number;
  orderItems: CheckoutOrderItem[];
  isStartingCheckout: boolean;
  checkoutError: string;
  onCheckout: (data: CheckoutFlowSubmitData) => Promise<void>;
  onAccountEmail?: (email: string) => void;
}

type AccountState =
  | { status: 'loading' }
  | { status: 'guest' }
  | { status: 'account'; email: string; customer: CheckoutCustomerData | null; address: CheckoutAddressData | null };

function customerFromProfile(profile: AccountProfile): CheckoutCustomerData | null {
  if (!profile.fullName && !profile.cpf && !profile.phone) return null;
  return { name: profile.fullName, cpf: formatCpf(profile.cpf), phone: formatPhone(profile.phone) };
}

function addressFromProfile(profile: AccountProfile): CheckoutAddressData | null {
  const address = profile.shippingAddress;
  return address ? { ...address, zipcode: formatZipcode(address.zipcode) } : null;
}

function toCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export default function CheckoutFlow({
  customerEmail,
  subtotal,
  orderItems,
  isStartingCheckout,
  checkoutError,
  onCheckout,
  onAccountEmail,
}: CheckoutFlowProps) {
  const [account, setAccount] = useState<AccountState>({ status: 'loading' });
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);
  const [flowState, setFlowState] = useState<CheckoutFlowState>({
    customer: null,
    address: null,
    shipping: null,
    paymentMethod: null,
  });

  const accountEmail = account.status === 'account' ? account.email : null;
  const accountCustomer = account.status === 'account' ? account.customer : null;
  const accountAddress = account.status === 'account' ? account.address : null;

  useEffect(() => {
    let active = true;
    void getAccountProfile().then((profile) => {
      if (!active) return;
      setAccount(
        profile
          ? {
              status: 'account',
              email: profile.email,
              customer: customerFromProfile(profile),
              address: addressFromProfile(profile),
            }
          : { status: 'guest' },
      );
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (accountEmail) onAccountEmail?.(accountEmail);
  }, [accountEmail, onAccountEmail]);

  const emailReady = isValidEmail((accountEmail ?? customerEmail).trim().toLowerCase());
  const shippingPrice = flowState.shipping?.price ?? 0;
  const preview = pixPreview(subtotal, shippingPrice);
  const total = flowState.paymentMethod === 'pix' ? preview.pixTotal : preview.cardTotal;

  async function handleCustomerSubmit(customer: CheckoutCustomerData) {
    setFlowState((current) => ({ ...current, customer }));
    setActiveStep(2);
  }

  async function handleAddressSubmit(address: CheckoutAddressData) {
    setFlowState((current) => ({
      ...current,
      address,
      shipping: null,
    }));
    setActiveStep(3);
  }

  async function handleCheckout() {
    if (!flowState.customer || !flowState.address || !flowState.shipping || !flowState.paymentMethod) {
      return;
    }

    await onCheckout({
      customer: flowState.customer,
      address: flowState.address,
      shipping: flowState.shipping,
      paymentMethod: flowState.paymentMethod,
    });
  }

  return (
    <div className={styles.container}>
      {account.status === 'account' ? (
        <p className={styles.account}>
          E-mail da conta: <strong>{account.email}</strong>
        </p>
      ) : null}
      {account.status === 'guest' ? (
        <p className={styles.account}>
          Já tem conta? <Link href="/entrar?voltar=/carrinho">Entrar</Link>
        </p>
      ) : null}

      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitle}>
            <span>1</span>
            <div>
              <strong>Dados pessoais</strong>
              <small>Nome, CPF e telefone para envio e nota.</small>
            </div>
          </div>

          {flowState.customer && activeStep !== 1 ? (
            <button type="button" onClick={() => setActiveStep(1)}>
              Editar
            </button>
          ) : null}
        </div>

        {flowState.customer && activeStep !== 1 ? (
          <dl className={styles.summaryGrid}>
            <div className={styles.summaryItem}>
              <dt>Nome</dt>
              <dd>{flowState.customer.name}</dd>
            </div>
            <div className={styles.summaryItem}>
              <dt>CPF</dt>
              <dd>{flowState.customer.cpf}</dd>
            </div>
            <div className={styles.summaryItem}>
              <dt>Telefone</dt>
              <dd>{flowState.customer.phone}</dd>
            </div>
          </dl>
        ) : (
          <CustomerDataForm
            initialValue={flowState.customer ?? accountCustomer}
            onSubmit={handleCustomerSubmit}
          />
        )}
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitle}>
            <span>2</span>
            <div>
              <strong>Endereco de entrega</strong>
              <small>Use o CEP para preencher e ajuste o que precisar.</small>
            </div>
          </div>

          {flowState.address && activeStep !== 2 ? (
            <button type="button" onClick={() => setActiveStep(2)}>
              Editar
            </button>
          ) : null}
        </div>

        {!flowState.customer ? (
          <p className={styles.locked}>
            Complete os dados pessoais para liberar esta etapa.
          </p>
        ) : flowState.address && activeStep !== 2 ? (
          <dl className={styles.summaryGrid}>
            <div className={styles.summaryItem}>
              <dt>CEP</dt>
              <dd>{flowState.address.zipcode}</dd>
            </div>
            <div className={styles.summaryItem}>
              <dt>Endereco</dt>
              <dd>
                {flowState.address.street}, {flowState.address.number}
              </dd>
            </div>
            <div className={styles.summaryItem}>
              <dt>Bairro</dt>
              <dd>{flowState.address.neighborhood}</dd>
            </div>
            <div className={styles.summaryItem}>
              <dt>Cidade / UF</dt>
              <dd>
                {flowState.address.city} - {flowState.address.state}
              </dd>
            </div>
          </dl>
        ) : (
          <AddressForm
            initialValue={flowState.address ?? accountAddress}
            onSubmit={handleAddressSubmit}
          />
        )}
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitle}>
            <span>3</span>
            <div>
              <strong>Frete e pagamento</strong>
              <small>Escolha como receber e como pagar.</small>
            </div>
          </div>
        </div>

        {!flowState.address ? (
          <p className={styles.locked}>
            Complete o endereco para calcular as opcoes de frete.
          </p>
        ) : (
          <>
            <ShippingOptions
              zipcode={flowState.address.zipcode}
              orderItems={orderItems}
              selectedOption={flowState.shipping}
              onSelect={(shipping) =>
                setFlowState((current) => ({ ...current, shipping }))
              }
            />

            {flowState.shipping ? (
              <PaymentMethodSelector
                subtotal={subtotal}
                shippingPrice={shippingPrice}
                value={flowState.paymentMethod}
                onChange={(paymentMethod) =>
                  setFlowState((current) => ({ ...current, paymentMethod }))
                }
              />
            ) : null}

            <div className={styles.pricing}>
              <div className={styles.pricingRow}>
                <span>Subtotal</span>
                <strong>{toCurrency(subtotal)}</strong>
              </div>
              <div className={styles.pricingRow}>
                <span>Frete</span>
                <strong>
                  {flowState.shipping ? toCurrency(flowState.shipping.price) : 'Selecione'}
                </strong>
              </div>
              <div className={`${styles.pricingRow} ${styles.totalRow}`}>
                <span>Total</span>
                <strong>{toCurrency(total)}</strong>
              </div>
            </div>

            {!emailReady ? (
              <p className={styles.inlineHint}>
                Informe um e-mail valido acima para finalizar o pagamento.
              </p>
            ) : null}

            {checkoutError ? (
              <p className={styles.inlineError} role="alert">
                {checkoutError}
              </p>
            ) : null}

            <button
              type="button"
              className={styles.checkoutButton}
              onClick={() => void handleCheckout()}
              disabled={
                isStartingCheckout ||
                !emailReady ||
                !flowState.customer ||
                !flowState.address ||
                !flowState.shipping ||
                !flowState.paymentMethod
              }
            >
              {isStartingCheckout ? 'Redirecionando...' : 'Ir para pagamento seguro'}
            </button>

            <small className={styles.footerNote}>
              O pagamento é concluído em ambiente seguro.
            </small>
          </>
        )}
      </section>
    </div>
  );
}
