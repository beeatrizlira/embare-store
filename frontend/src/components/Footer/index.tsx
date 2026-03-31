'use client';

import Link from 'next/link';
import { Icon } from '@iconify/react';
import styles from './styles.module.scss';

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        {/* A MARCA */}
        <div className={styles.column}>
          <h4>A MARCA</h4>
          <Link href="/sobre">Sobre nós</Link>
          <Link href="/lojas">Lojas</Link>
          <Link href="/seja-um-franqueado">Seja um franqueado</Link>
          <Link href="/grupo">Grupo</Link>
        </div>

        {/* INFORMAÇÕES */}
        <div className={styles.column}>
          <h4>INFORMAÇÕES ÚTEIS</h4>
          <Link href="/faq">FAQ</Link>
          <Link href="/blog">Blog</Link>
          <Link href="/formas-de-pagamento">Formas de pagamento</Link>
          <Link href="/politica-de-privacidade">Política de Privacidade</Link>
          <Link href="/trocas-e-devolucoes">Trocas e Devoluções</Link>
          <Link href="/termos-e-condicoes">Termos e Condições</Link>
        </div>

        {/* CONTATO */}
        <div className={styles.column}>
          <h4>FALE CONOSCO</h4>
          <Link href="/troca-facil">Troca Fácil</Link>
          <Link href="/contato">Para atendimento: clique aqui</Link>
          <span className={styles.phone}>(11) 99999-9999</span>
        </div>

        {/* PAGAMENTOS */}
        {/* <div className={styles.column}>
          <h4>FORMAS DE PAGAMENTO</h4>

          <div className={styles.payments}>
            <Icon icon="logos:visa" />
            <Icon icon="logos:mastercard" />
            <Icon icon="logos:american-express" />
            <Icon icon="logos:pix" />
            <Icon icon="simple-icons:picpay" />
          </div>
        </div> */}
      </div>

      {/* SOCIAL */}
      <div className={styles.bottom}>
        <div className={styles.social}>
          <a href="#" aria-label="Instagram">
            <Icon icon="mdi:instagram" />
          </a>
          <a href="#" aria-label="Facebook">
            <Icon icon="mdi:facebook" />
          </a>
        </div>

        <p className={styles.copy}>
          © {new Date().getFullYear()} Sua Loja. Todos os direitos reservados.
        </p>
      </div>
    </footer>
  );
}
