import type { Metadata } from 'next';
import AccountPage from '@/components/AccountPage';
import styles from '@/components/AccountForm/form.module.scss';
import { safeReturnPath } from '@/services/account/return-path';
import LoginForm from './LoginForm';

export const metadata: Metadata = { title: 'Entrar — Embare Pearls' };

type SearchParams = Record<string, string | string[] | undefined>;

interface LoginPageProps {
  searchParams: Promise<SearchParams>;
}

const NOTICES: Array<[param: string, message: string]> = [
  ['confirmado', 'E-mail confirmado. Agora é só entrar.'],
  ['senha', 'Senha alterada. Entre com a nova senha.'],
  ['excluida', 'Sua conta foi excluída.'],
];

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const voltar = typeof params.voltar === 'string' ? params.voltar : null;
  const notice = NOTICES.find(([param]) => params[param] === '1')?.[1];

  return (
    <AccountPage title="Entrar">
      {notice ? (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      ) : null}
      <LoginForm returnPath={safeReturnPath(voltar)} />
    </AccountPage>
  );
}
