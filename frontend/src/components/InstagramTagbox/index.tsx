'use client';

import styles from './styles.module.scss';

export default function InstagramTagbox() {
  return (
    <section className={styles.section}>
      <h2 className={styles.title}>SIGA @EMBARE_PEARLS</h2>

      <iframe
        className={styles.iframe}
        src="https://widget.taggbox.com/315774?website=1"
        loading="lazy"
        allow="fullscreen"
      />
    </section>
  );
}
