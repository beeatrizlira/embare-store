import type { LegalPageContent } from '@/services/Strapi/LegalPages';
import MarkdownContent from '@/components/MarkdownContent';
import styles from './styles.module.scss';

interface LegalContentPageProps {
  breadcrumb: string;
  content: LegalPageContent;
}

export default function LegalContentPage({
  breadcrumb,
  content,
}: LegalContentPageProps) {
  return (
    <>
      <section className={`${styles.hero} main-grid`}>
        <p className={styles.breadcrumb}>{breadcrumb}</p>
        <div className={styles.heroContent}>
          <h1 className={styles.title}>{content.title}</h1>
          <p className={styles.subtitle}>{content.subtitle}</p>
        </div>
      </section>

      <section className={`${styles.contentSection} main-grid`}>
        {content.content ? (
          <article className={styles.contentCard}>
            <MarkdownContent content={content.content} />
          </article>
        ) : (
          <div className={styles.emptyState}>
            <h2>Conteudo indisponivel no momento</h2>
            <p>Esta pagina sera atualizada em breve.</p>
          </div>
        )}
      </section>
    </>
  );
}
