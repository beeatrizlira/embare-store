import Footer from '@/components/Footer';
import Header from '@/components/Header';
import LegalContentPage from '@/components/LegalContentPage';
import {
  LegalPageContent,
  getTermsPageContent,
} from '@/services/Strapi/LegalPages';
import styles from './styles.module.scss';

export default async function TermsAndConditionsPage() {
  let content: LegalPageContent = {
    title: 'Termos e Condicoes',
    subtitle: 'Regras para uso do site e realizacao de compras.',
    content: '',
  };

  try {
    content = await getTermsPageContent();
  } catch {
    // fallback local
  }

  return (
    <div className={styles.page}>
      <Header />
      <main className={styles.main}>
        <LegalContentPage breadcrumb="Institucional" content={content} />
      </main>
      <Footer />
    </div>
  );
}
