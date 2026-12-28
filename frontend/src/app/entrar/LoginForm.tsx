'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Field from '@/components/AccountForm/Field';
import { useFocusFirstError } from '@/components/AccountForm/useFocusFirstError';
import styles from '@/components/AccountForm/form.module.scss';
import { postAccount } from '@/services/account/client';
import { errorMessage, RESEND_CONFIRMATION_MESSAGE } from '@/services/account/messages';
import { hasErrors, validateEmail, type FormErrors } from '@/services/account/validation';

interface LoginFormProps {
  returnPath: string;
}

export default function LoginForm({ returnPath }: LoginFormProps) {
  const router = useRouter();
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { formRef, focusFirstError } = useFocusFirstError();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '');
    const password = String(data.get('password') ?? '');

    setFormError(null);
    setUnconfirmedEmail(null);
    setResendNotice(null);
    const fieldErrors = validateEmail(email);
    setErrors(fieldErrors);
    if (hasErrors(fieldErrors)) {
      focusFirstError();
      return;
    }

    setSubmitting(true);
    const result = await postAccount('entrar', { email, password });
    if (result.ok) {
      router.replace(returnPath);
      router.refresh();
      return;
    }

    setSubmitting(false);
    if (result.error === 'not_confirmed') setUnconfirmedEmail(email);
    else setFormError(errorMessage(result.error));
  }

  async function resendConfirmation() {
    if (!unconfirmedEmail) return;
    setSubmitting(true);
    const result = await postAccount('reenviar-confirmacao', { email: unconfirmedEmail });
    setSubmitting(false);
    setResendNotice(result.ok ? RESEND_CONFIRMATION_MESSAGE : errorMessage(result.error));
  }

  return (
    <form ref={formRef} className={styles.form} onSubmit={handleSubmit} noValidate>
      {formError ? (
        <p className={styles.error} role="alert">
          {formError}
        </p>
      ) : null}
      {unconfirmedEmail ? (
        <div className={styles.error} role="alert">
          <p>{errorMessage('not_confirmed')}</p>
          {resendNotice ? (
            <p role="status">{resendNotice}</p>
          ) : (
            <button type="button" className={styles.submit} onClick={resendConfirmation} disabled={submitting}>
              Reenviar link de confirmação
            </button>
          )}
        </div>
      ) : null}
      <Field label="E-mail" name="email" type="email" autoComplete="email" error={errors.email} />
      <Field label="Senha" name="password" type="password" autoComplete="current-password" error={errors.password} />
      <button type="submit" className={styles.submit} disabled={submitting}>
        Entrar
      </button>
      <p className={styles.links}>
        <Link href="/cadastro">Criar conta</Link>
        <Link href="/esqueci-senha">Esqueci minha senha</Link>
      </p>
    </form>
  );
}
