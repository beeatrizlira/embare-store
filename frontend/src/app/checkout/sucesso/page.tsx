import CheckoutSuccessPage from '@/components/CheckoutSuccessPage';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import styles from './styles.module.scss';

export default function CheckoutSuccessRoutePage() {
  return (
    <div className={styles.page}>
      <Header />
      <main className={styles.main}>
        <CheckoutSuccessPage />
      </main>
      <Footer />
    </div>
  );
}
