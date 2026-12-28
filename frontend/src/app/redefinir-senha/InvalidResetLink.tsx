import Link from 'next/link';
import styles from '@/components/AccountForm/form.module.scss';
import { errorMessage } from '@/services/account/messages';

export default function InvalidResetLink() {
  return (
    <div className={styles.error} role="alert">
      <p>{errorMessage('invalid_link', 'reset')}</p>
      <p className={styles.links}>
        <Link href="/esqueci-senha">Pedir um novo link</Link>
      </p>
    </div>
  );
}
