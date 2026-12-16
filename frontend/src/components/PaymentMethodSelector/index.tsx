'use client';

import styles from './styles.module.scss';
import type { PaymentMethod } from '@/services/Strapi/Checkout';
import { pixPreview } from '@/utils/pixPreview';

interface PaymentMethodSelectorProps {
  subtotal: number;
  shippingPrice: number;
  value: PaymentMethod | null;
  onChange: (method: PaymentMethod) => void;
}

function toCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export default function PaymentMethodSelector({
  subtotal,
  shippingPrice,
  value,
  onChange,
}: PaymentMethodSelectorProps) {
  const preview = pixPreview(subtotal, shippingPrice);

  const options: Array<{ method: PaymentMethod; label: string; total: number; detail: string }> = [
    { method: 'pix', label: 'Pix', total: preview.pixTotal, detail: '5% de desconto' },
    { method: 'card', label: 'Cartão de crédito', total: preview.cardTotal, detail: 'em até 6x sem juros' },
  ];

  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>Forma de pagamento</legend>

      <div className={styles.options}>
        {options.map((option) => (
          <label
            key={option.method}
            className={`${styles.option} ${value === option.method ? styles.optionSelected : ''}`}
          >
            <input
              type="radio"
              name="paymentMethod"
              value={option.method}
              checked={value === option.method}
              onChange={() => onChange(option.method)}
            />
            <span className={styles.optionLabel}>{option.label}</span>
            <span className={styles.optionDetail}>{option.detail}</span>
            <strong className={styles.optionTotal}>{toCurrency(option.total)}</strong>
          </label>
        ))}
      </div>

      {value === 'pix' ? (
        <dl className={styles.pixSummary}>
          <div>
            <dt>Desconto Pix (5%)</dt>
            <dd>- {toCurrency(preview.pixDiscount)}</dd>
          </div>
          <div>
            <dt>Total no Pix</dt>
            <dd>{toCurrency(preview.pixTotal)}</dd>
          </div>
        </dl>
      ) : null}
    </fieldset>
  );
}
