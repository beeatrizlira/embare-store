'use client';

import { useState, type FormEvent } from 'react';
import Field from './Field';
import { useFocusFirstError } from './useFocusFirstError';
import styles from './form.module.scss';
import { postAccount } from '@/services/account/client';
import { errorMessage, RESEND_CONFIRMATION_MESSAGE } from '@/services/account/messages';
import { hasErrors, validateEmail, type FormErrors } from '@/services/account/validation';

export default function ResendConfirmationForm() {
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
    const result = await postAccount('reenviar-confirmacao', { email });
    setSubmitting(false);

    if (result.ok) setSent(true);
    else setFormError(errorMessage(result.error));
  }

  if (sent) {
    return (
      <p className={styles.notice} role="status">
        {RESEND_CONFIRMATION_MESSAGE}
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
        Reenviar link de confirmação
      </button>
    </form>
  );
}
