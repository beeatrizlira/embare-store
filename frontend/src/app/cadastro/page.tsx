import type { Metadata } from 'next';
import AccountPage from '@/components/AccountPage';
import RegisterForm from './RegisterForm';

export const metadata: Metadata = { title: 'Criar conta — Embare Pearls' };

export default function RegisterPage() {
  return (
    <AccountPage title="Criar conta">
      <RegisterForm />
    </AccountPage>
  );
}
