'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Field from '@/components/AccountForm/Field';
import { useFocusFirstError } from '@/components/AccountForm/useFocusFirstError';
import styles from '@/components/AccountForm/form.module.scss';
import { postAccount } from '@/services/account/client';
import { errorMessage } from '@/services/account/messages';
import { hasErrors, toFieldMessages, validateNewPassword, type FormErrors } from '@/services/account/validation';
import InvalidResetLink from './InvalidResetLink';

interface ResetPasswordFormProps {
  code: string;
}

export default function ResetPasswordForm({ code }: ResetPasswordFormProps) {
  const router = useRouter();
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [invalidLink, setInvalidLink] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { formRef, focusFirstError } = useFocusFirstError();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get('password') ?? '');
    const passwordConfirmation = String(data.get('passwordConfirmation') ?? '');

    setFormError(null);
    setInvalidLink(false);
    const fieldErrors = validateNewPassword(password, passwordConfirmation);
    setErrors(fieldErrors);
    if (hasErrors(fieldErrors)) {
      focusFirstError();
      return;
    }

    setSubmitting(true);
    const result = await postAccount('nova-senha', { code, password, passwordConfirmation });
    if (result.ok) {
      router.replace('/entrar?senha=1');
      return;
    }

    setSubmitting(false);
    if (result.error === 'invalid_link') {
      setInvalidLink(true);
    } else if (result.fields) {
      setErrors(toFieldMessages(result.fields));
      focusFirstError();
    } else {
      setFormError(errorMessage(result.error));
    }
  }

  return (
    <form ref={formRef} className={styles.form} onSubmit={handleSubmit} noValidate>
      {invalidLink ? <InvalidResetLink /> : null}
      {formError ? (
        <p className={styles.error} role="alert">
          {formError}
        </p>
      ) : null}
      <Field label="Nova senha" name="password" type="password" autoComplete="new-password" error={errors.password} />
      <Field
        label="Repita a nova senha"
        name="passwordConfirmation"
        type="password"
        autoComplete="new-password"
        error={errors.passwordConfirmation}
      />
      <button type="submit" className={styles.submit} disabled={submitting}>
        Salvar nova senha
      </button>
    </form>
  );
}
