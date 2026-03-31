import Image from 'next/image';
import Footer from '@/components/Footer';
import Header from '@/components/Header';
import MarkdownContent from '@/components/MarkdownContent';
import {
  AboutPageContent,
  getAboutPageContent,
} from '@/services/Strapi/AboutPage';
import { getStrapiMediaUrl } from '@/utils/strapiMedia';
import styles from './styles.module.scss';

export default async function AboutPage() {
  let content: AboutPageContent = {
    title: 'Sobre nos',
    subtitle: 'Conheca nossa historia e o que inspira cada colecao.',
    content: '',
    coverImageUrl: '',
    coverImageAlt: '',
  };

  try {
    content = await getAboutPageContent();
  } catch {
    // mantem fallback local
  }

  const hasCover = Boolean(content.coverImageUrl);

  return (
    <div className={styles.page}>
      <Header />
      <main className={styles.main}>
        <section className={`${styles.aboutSection} main-grid`}>
          <div className={`${styles.layout} ${hasCover ? styles.withCover : styles.noCover}`}>
            {hasCover ? (
              <div className={styles.mediaColumn}>
                <figure className={styles.cover}>
                  <Image
                    src={getStrapiMediaUrl(content.coverImageUrl)}
                    alt={content.coverImageAlt || content.title}
                    width={1200}
                    height={1400}
                    className={styles.coverImage}
                    unoptimized
                  />
                </figure>

              </div>
            ) : null}

            <article className={styles.contentCard}>
              <h1 className={styles.title}>{content.title}</h1>

              {content.content ? (
                <MarkdownContent content={content.content} variant="about" />
              ) : (
                <div className={styles.emptyState}>
                  <h2>Conteudo indisponivel no momento</h2>
                  <p>Esta pagina sera atualizada em breve.</p>
                </div>
              )}
            </article>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
