'use client';

import { useState, type FormEvent } from 'react';
import Field from '@/components/AccountForm/Field';
import { useFocusFirstError } from '@/components/AccountForm/useFocusFirstError';
import styles from '@/components/AccountForm/form.module.scss';
import { postAccount } from '@/services/account/client';
import { errorMessage, PASSWORD_RESET_REQUESTED_MESSAGE } from '@/services/account/messages';
import { hasErrors, validateEmail, type FormErrors } from '@/services/account/validation';

const BLOCKING_ERRORS = ['rate_limited', 'unavailable'];

export default function ForgotPasswordForm() {
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { formRef, focusFirstError } = useFocusFirstError();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email') ?? '');

    setFormError(null);
    const fieldErrors = validateEmail(email);
    setErrors(fieldErrors);
    if (hasErrors(fieldErrors)) {
      focusFirstError();
      return;
    }

    setSubmitting(true);
    const result = await postAccount('esqueci-senha', { email });
    setSubmitting(false);

    if (!result.ok && result.error && BLOCKING_ERRORS.includes(result.error)) setFormError(errorMessage(result.error));
    else setSent(true);
  }

  if (sent) {
    return (
      <p className={styles.notice} role="status">
        {PASSWORD_RESET_REQUESTED_MESSAGE}
      </p>
    );
  }

  return (
    <form ref={formRef} className={styles.form} onSubmit={handleSubmit} noValidate>
      {formError ? (
        <p className={styles.error} role="alert">
          {formError}
        </p>
      ) : null}
      <Field label="E-mail" name="email" type="email" autoComplete="email" error={errors.email} />
      <button type="submit" className={styles.submit} disabled={submitting}>
        Enviar link
      </button>
    </form>
  );
}
