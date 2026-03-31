'use client';

import { Icon } from '@iconify/react';
import styles from './styles.module.scss';

const benefits = [
  {
    id: 'guarantee',
    title: 'Garantia de 1 ano',
    description: 'Semijoias com garantia contra defeitos de fabricação.',
    icon: 'ph:seal-check-light',
  },
  {
    id: 'shipping',
    title: 'Envio rápido',
    description: 'Seu pedido preparado com cuidado e enviado o quanto antes.',
    icon: 'ph:truck-light',
  },
  {
    id: 'exchange',
    title: 'Troca fácil',
    description: 'Processo simples e sem burocracia.',
    icon: 'ph:arrows-clockwise-light',
  },
  {
    id: 'payment',
    title: 'Pagamento seguro',
    description: 'Compre com tranquilidade em um ambiente protegido.',
    icon: 'ph:lock-key-light',
  },
];

export default function BenefitsSection() {
  return (
    <section className={styles.container}>
      <header className={styles.header}>
        <h2 className={styles.title}>A experiência da nossa loja</h2>
        <p className={styles.subtitle}>Conheça as vantagens de comprar com a gente</p>
      </header>

      <ul className={styles.benefitsList}>
        {benefits.map((item) => (
          <li key={item.id} className={styles.benefitItem}>
            <article className={styles.card}>
              <Icon icon={item.icon} className={styles.icon} />
              <h3 className={styles.cardTitle}>{item.title}</h3>
              <p className={styles.cardDescription}>{item.description}</p>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}
