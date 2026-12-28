import type { Metadata } from 'next';
import AccountPage from '@/components/AccountPage';
import ForgotPasswordForm from './ForgotPasswordForm';

export const metadata: Metadata = { title: 'Esqueci minha senha — Embare Pearls' };

export default function ForgotPasswordPage() {
  return (
    <AccountPage title="Esqueci minha senha">
      <ForgotPasswordForm />
    </AccountPage>
  );
}
