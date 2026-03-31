import Image from 'next/image';
import styles from './styles.module.scss';
import { StrapiImage } from '@/types/Strapi';
import Link from 'next/link';
import { getStrapiMediaUrl } from '@/utils/strapiMedia';

export interface ProductCard {
  name: string;
  price: number;
  documentId: string;
  slug?: string;
  salePrice?: number | null;
  description: string;
  images: StrapiImage['attributes'][];
}

export default function ProductCard({
  images,
  name,
  price,
  salePrice,
  documentId,
  slug,
}: ProductCard) {
  const image = images[0];
  const imageUrl = image ? getStrapiMediaUrl(image.url) : '/collection-anel.png';
  const formattedPrice = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
  const url = `/produto/${slug || documentId}`;
  return (
    <article className={styles.container}>
      <Link className={styles.link} href={url}>
        <div className={styles.coverContainer}>
          <Image
            src={imageUrl}
            alt={image?.alternativeText || name}
            width={200}
            height={200}
            unoptimized
            className={styles.cover}
          />
        </div>
        <div className={styles.data}>
          <h3 className={styles.name}>{name}</h3>
          <p className={styles.price}>
            {salePrice && (
              <span className={styles.oldPrice} aria-hidden="true">
                {formattedPrice.format(salePrice)}
              </span>
            )}
            <strong className={styles.currentPrice}>
              <data value={price}>{formattedPrice.format(price)}</data>
            </strong>
          </p>
        </div>
      </Link>
    </article>
  );
}
