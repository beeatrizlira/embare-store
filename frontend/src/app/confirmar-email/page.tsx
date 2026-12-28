import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import AccountPage from '@/components/AccountPage';
import ResendConfirmationForm from '@/components/AccountForm/ResendConfirmationForm';
import styles from '@/components/AccountForm/form.module.scss';
import { strapiServerFetch, type StrapiServerResult } from '@/lib/strapi-server';
import { errorMessage } from '@/services/account/messages';

export const metadata: Metadata = { title: 'Confirmar e-mail — Embare Pearls' };

interface ConfirmEmailPageProps {
  searchParams: Promise<{ confirmation?: string | string[] }>;
}

function failureMessage(result: StrapiServerResult | null): string {
  if (result?.error === 'unavailable') return errorMessage('unavailable');
  if (result?.status === 429) return errorMessage('rate_limited');
  return errorMessage('invalid_link', 'confirmation');
}

export default async function ConfirmEmailPage({ searchParams }: ConfirmEmailPageProps) {
  const { confirmation } = await searchParams;

  let result: StrapiServerResult | null = null;
  if (typeof confirmation === 'string' && confirmation !== '') {
    result = await strapiServerFetch('/conta/confirmar', { method: 'POST', body: { confirmation } });
    if (result.status >= 200 && result.status < 300) redirect('/entrar?confirmado=1');
  }

  return (
    <AccountPage title="Confirmar e-mail">
      <p className={styles.error} role="alert">
        {failureMessage(result)}
      </p>
      <ResendConfirmationForm />
    </AccountPage>
  );
}
