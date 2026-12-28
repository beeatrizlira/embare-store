import type { Metadata } from 'next';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import styles from './styles.module.scss';

export const metadata: Metadata = { title: 'Formas de pagamento — Embare Pearls' };

export default function PaymentMethodsPage() {
  return (
    <div className={styles.page}>
      <Header />
      <main className={styles.main}>
        <article className={`${styles.content} main-grid`}>
          <h1 className={styles.title}>Formas de pagamento</h1>
          <p>
            O pagamento é feito numa página segura do Asaas, nossa parceira de pagamentos. Os dados do
            seu cartão não passam pela loja.
          </p>

          <section>
            <h2>Pix</h2>
            <p>5% de desconto nos produtos ao pagar com Pix. O frete não entra no desconto.</p>
            <p>
              O código Pix vale por 30 minutos. Se o prazo acabar, é só voltar ao carrinho e finalizar
              o pedido de novo.
            </p>
            <p>O pedido é confirmado assim que o pagamento é aprovado.</p>
          </section>

          <section>
            <h2>Cartão de crédito</h2>
            <p>À vista ou parcelado em até 6x sem juros.</p>
            <p>O pedido é confirmado assim que a operadora do cartão aprova o pagamento.</p>
          </section>
        </article>
      </main>
      <Footer />
    </div>
  );
}
