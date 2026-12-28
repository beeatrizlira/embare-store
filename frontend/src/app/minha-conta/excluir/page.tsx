import type { Metadata } from 'next';
import styles from '@/components/AccountForm/form.module.scss';
import { requireAccount } from '../account-session';
import DeleteAccountForm from './DeleteAccountForm';

export const metadata: Metadata = { title: 'Excluir conta — Embare Pearls' };

export default async function DeleteAccountPage() {
  await requireAccount('/minha-conta/excluir');

  return (
    <>
      <h1>Excluir conta</h1>
      <p className={styles.text}>
        A exclusão não pode ser desfeita. Sua conta e seus dados salvos (nome, telefone, CPF e endereço) serão
        apagados.
      </p>
      <p className={styles.text}>Os pedidos já feitos ficam guardados pela loja por obrigação legal.</p>
      <DeleteAccountForm />
    </>
  );
}
