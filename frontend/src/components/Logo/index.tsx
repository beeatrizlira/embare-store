import Link from 'next/link';
import styles from './styles.module.scss';

export default function Logo() {
  return (
    <div>
      <Link href="/" className={styles.logoLink}>
        <h1 className={styles.logo}>EMBARE</h1>
      </Link>
    </div>
  );
}
