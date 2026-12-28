import type { Metadata } from 'next';
import AccountPage from '@/components/AccountPage';
import InvalidResetLink from './InvalidResetLink';
import ResetPasswordForm from './ResetPasswordForm';

export const metadata: Metadata = { title: 'Criar nova senha — Embare Pearls' };

interface ResetPasswordPageProps {
  searchParams: Promise<{ code?: string | string[] }>;
}

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const { code } = await searchParams;

  return (
    <AccountPage title="Criar nova senha">
      {typeof code === 'string' && code !== '' ? <ResetPasswordForm code={code} /> : <InvalidResetLink />}
    </AccountPage>
  );
}
