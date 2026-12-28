'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Field from '@/components/AccountForm/Field';
import { useFocusFirstError } from '@/components/AccountForm/useFocusFirstError';
import styles from '@/components/AccountForm/form.module.scss';
import { postAccount } from '@/services/account/client';
import { errorMessage } from '@/services/account/messages';
import type { FormErrors } from '@/services/account/validation';

export default function DeleteAccountForm() {
  const router = useRouter();
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { formRef, focusFirstError } = useFocusFirstError();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password') ?? '');

    setErrors({});
    setFormError(null);
    setSubmitting(true);
    const result = await postAccount('excluir', { password });
    if (result.ok) {
      router.replace('/entrar?excluida=1');
      router.refresh();
      return;
    }

    setSubmitting(false);
    if (result.error === 'wrong_password') {
      setErrors({ password: errorMessage('wrong_password', 'deleteAccount') });
      focusFirstError();
    } else {
      setFormError(errorMessage(result.error));
    }
  }

  return (
    <form ref={formRef} className={styles.form} onSubmit={handleSubmit} noValidate>
      {formError ? (
        <p className={styles.error} role="alert">
          {formError}
        </p>
      ) : null}
      <Field label="Senha" name="password" type="password" autoComplete="current-password" error={errors.password} />
      <button type="submit" className={styles.submit} disabled={submitting}>
        Excluir minha conta
      </button>
    </form>
  );
}
