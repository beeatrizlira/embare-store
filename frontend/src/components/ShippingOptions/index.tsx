'use client';

import { useEffect } from 'react';
import styles from './styles.module.scss';
import { useShipping } from '@/hooks/useShipping';
import type { ShippingOption } from '@/services/Strapi/Shipping';
import type { CheckoutOrderItem } from '@/components/CheckoutFlow/types';

interface ShippingOptionsProps {
  zipcode: string;
  orderItems: CheckoutOrderItem[];
  selectedOption?: ShippingOption | null;
  onSelect: (option: ShippingOption) => void;
}

function toCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

function toDeadline(days: number): string {
  if (days <= 1) return '1 dia util';
  return `${days} dias uteis`;
}

export default function ShippingOptions({
  zipcode,
  orderItems,
  selectedOption,
  onSelect,
}: ShippingOptionsProps) {
  const { options, selected, loading, error, calculate, select } = useShipping();
  const orderItemsKey = JSON.stringify(orderItems);
  const selectedId = selectedOption?.id ?? selected?.id ?? null;

  useEffect(() => {
    const cleanZip = zipcode.replace(/\D/g, '');
    if (cleanZip.length !== 8 || orderItems.length === 0) {
      return;
    }

    const parsedItems = JSON.parse(orderItemsKey) as CheckoutOrderItem[];
    void calculate(cleanZip, parsedItems);
  }, [calculate, orderItems.length, orderItemsKey, zipcode]);

  useEffect(() => {
    if (!selectedOption) return;

    const matchedOption = options.find((option) => option.id === selectedOption.id);
    if (matchedOption) {
      select(matchedOption);
    }
  }, [options, select, selectedOption]);

  async function retry() {
    const cleanZip = zipcode.replace(/\D/g, '');
    const parsedItems = JSON.parse(orderItemsKey) as CheckoutOrderItem[];
    await calculate(cleanZip, parsedItems);
  }

  if (loading) {
    return (
      <div className={styles.grid} aria-live="polite">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className={styles.skeletonCard} aria-hidden="true">
            <span className={styles.skeletonLine} />
            <span className={styles.skeletonLineShort} />
            <span className={styles.skeletonFooter} />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.feedback}>
        <p>{error}</p>
        <button type="button" onClick={() => void retry()}>
          Tentar novamente
        </button>
      </div>
    );
  }

  if (options.length === 0) {
    return (
      <div className={styles.feedback}>
        <p>Nenhuma opcao de frete foi encontrada para este CEP.</p>
        <button type="button" onClick={() => void retry()}>
          Recalcular frete
        </button>
      </div>
    );
  }

  return (
    <div className={styles.grid}>
      {options.map((option) => {
        const isSelected = selectedId === option.id;

        return (
          <button
            key={`${option.carrier}-${option.id}`}
            type="button"
            className={`${styles.card} ${isSelected ? styles.cardSelected : ''}`}
            onClick={() => {
              select(option);
              onSelect(option);
            }}
          >
            <div className={styles.cardTop}>
              <div>
                <strong>{option.name}</strong>
                <span>{option.carrier}</span>
              </div>
              {isSelected ? <em>Selecionado</em> : null}
            </div>

            <div className={styles.cardBottom}>
              <span>{toDeadline(option.deadline)}</span>
              <strong>{toCurrency(option.price)}</strong>
            </div>
          </button>
        );
      })}
    </div>
  );
}
