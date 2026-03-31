import Link from 'next/link';
import { Icon } from '@iconify/react';
import styles from './styles.module.scss';

export interface HelpCtaBannerProps {
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  className?: string;
}

export default function HelpCtaBanner({
  title,
  description,
  ctaLabel,
  ctaHref,
  className,
}: HelpCtaBannerProps) {
  const rootClassName = className
    ? `${styles.helpCtaBanner} ${className}`
    : styles.helpCtaBanner;

  return (
    <section className={rootClassName}>
      <div className={styles.content}>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.description}>{description}</p>
        <Link href={ctaHref} className={styles.cta}>
          <span>{ctaLabel}</span>
          <Icon icon="lucide:arrow-right" width={24} height={24} aria-hidden />
        </Link>
      </div>
    </section>
  );
}
