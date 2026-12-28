import type { Metadata } from 'next';
import { requireAccount } from '../account-session';
import ChangePasswordForm from './ChangePasswordForm';

export const metadata: Metadata = { title: 'Trocar senha — Embare Pearls' };

export default async function ChangePasswordPage() {
  await requireAccount('/minha-conta/senha');

  return (
    <>
      <h1>Trocar senha</h1>
      <ChangePasswordForm />
    </>
  );
}
