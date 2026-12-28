'use client';

import { errorMessage } from '@/services/account/messages';
import styles from './orders.module.scss';

export default function AccountError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className={styles.empty} role="alert">
      <p>{errorMessage('unavailable')}</p>
      <button type="button" onClick={reset}>
        Tentar de novo
      </button>
    </div>
  );
}
