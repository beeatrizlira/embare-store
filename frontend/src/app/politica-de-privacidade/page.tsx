import Footer from '@/components/Footer';
import Header from '@/components/Header';
import LegalContentPage from '@/components/LegalContentPage';
import {
  LegalPageContent,
  getPrivacyPageContent,
} from '@/services/Strapi/LegalPages';
import styles from './styles.module.scss';

export default async function PrivacyPolicyPage() {
  let content: LegalPageContent = {
    title: 'Politica de Privacidade',
    subtitle:
      'Saiba como coletamos, usamos e protegemos os seus dados pessoais.',
    content: '',
  };

  try {
    content = await getPrivacyPageContent();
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
