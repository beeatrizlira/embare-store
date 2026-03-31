import FaqAccordion from '@/components/FaqAccordion';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import { FaqPageContent, getFaqPageContent } from '@/services/Strapi/Faq';
import styles from './styles.module.scss';

export default async function FaqPage() {
  let faqPageContent: FaqPageContent = {
    title: 'Perguntas frequentes',
    subtitle: 'Tire suas duvidas sobre pedidos, pagamento e entrega.',
    items: [],
  };

  try {
    faqPageContent = await getFaqPageContent();
  } catch {
    // mantem fallback local quando API nao responde
  }

  return (
    <div className={styles.page}>
      <Header />
      <main className={styles.main}>
        <section className={`${styles.hero} main-grid`}>
          <p className={styles.breadcrumb}>Ajuda</p>
          <div className={styles.heroContent}>
            <h1 className={styles.title}>{faqPageContent.title}</h1>
            <p className={styles.subtitle}>{faqPageContent.subtitle}</p>
          </div>
        </section>

        <section className={`${styles.faqSection} main-grid`}>
          <FaqAccordion items={faqPageContent.items} />
        </section>
      </main>
      <Footer />
    </div>
  );
}
