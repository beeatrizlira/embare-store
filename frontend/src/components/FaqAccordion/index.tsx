'use client';

import { useState } from 'react';
import styles from './styles.module.scss';
import type { FaqItem } from '@/services/Strapi/Faq';

interface FaqAccordionProps {
  items: FaqItem[];
}

export default function FaqAccordion({ items }: FaqAccordionProps) {
  const [openItemId, setOpenItemId] = useState<number | null>(
    items.length > 0 ? items[0].id : null,
  );

  function toggleItem(itemId: number) {
    setOpenItemId((current) => (current === itemId ? null : itemId));
  }

  if (items.length === 0) {
    return (
      <div className={styles.emptyState}>
        <h2>Nenhuma pergunta disponivel</h2>
        <p>Em breve vamos publicar mais respostas por aqui.</p>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      {items.map((item) => {
        const isOpen = openItemId === item.id;
        const panelId = `faq-answer-${item.id}`;
        const buttonId = `faq-question-${item.id}`;

        return (
          <article
            key={item.id}
            className={`${styles.item} ${isOpen ? styles.itemOpen : ''}`}
          >
            <h2>
              <button
                id={buttonId}
                type="button"
                className={styles.trigger}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggleItem(item.id)}
              >
                <span>{item.question}</span>
                <span className={styles.icon} aria-hidden>
                  +
                </span>
              </button>
            </h2>

            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              className={styles.answerWrapper}
            >
              <div className={styles.answer}>
                <p>{item.answer}</p>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
