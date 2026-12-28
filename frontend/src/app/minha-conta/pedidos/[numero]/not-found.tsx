import Link from 'next/link';
import { errorMessage } from '@/services/account/messages';
import styles from '../../orders.module.scss';

export default function OrderNotFound() {
  return (
    <>
      <h1>{errorMessage('not_found')}</h1>
      <p className={styles.empty}>
        <Link href="/minha-conta">Ver meus pedidos</Link>
      </p>
    </>
  );
}
