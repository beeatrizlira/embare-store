'use client';

import { useState, type FormEvent } from 'react';
import Field from '@/components/AccountForm/Field';
import { useFocusFirstError } from '@/components/AccountForm/useFocusFirstError';
import styles from '@/components/AccountForm/form.module.scss';
import { postAccount } from '@/services/account/client';
import { errorMessage } from '@/services/account/messages';
import { hasErrors, toFieldMessages, validateNewPassword, type FormErrors } from '@/services/account/validation';

export default function ChangePasswordForm() {
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { formRef, focusFirstError } = useFocusFirstError();

  function showFieldErrors(fieldErrors: FormErrors) {
    setErrors(fieldErrors);
    focusFirstError();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get('currentPassword') ?? '');
    const password = String(data.get('password') ?? '');
    const passwordConfirmation = String(data.get('passwordConfirmation') ?? '');

    setFormError(null);
    setChanged(false);
    const fieldErrors = validateNewPassword(password, passwordConfirmation);
    setErrors(fieldErrors);
    if (hasErrors(fieldErrors)) {
      focusFirstError();
      return;
    }

    setSubmitting(true);
    const result = await postAccount('trocar-senha', { currentPassword, password, passwordConfirmation });
    setSubmitting(false);

    if (result.ok) {
      form.reset();
      setChanged(true);
    } else if (result.error === 'wrong_password') {
      showFieldErrors({ currentPassword: errorMessage('wrong_password', 'changePassword') });
    } else if (result.error === 'same_password') {
      showFieldErrors({ password: errorMessage('same_password') });
    } else if (result.fields) {
      showFieldErrors(toFieldMessages(result.fields));
    } else {
      setFormError(errorMessage(result.error));
    }
  }

  return (
    <form ref={formRef} className={styles.form} onSubmit={handleSubmit} noValidate>
      {changed ? (
        <p className={styles.notice} role="status">
          Senha alterada.
        </p>
      ) : null}
      {formError ? (
        <p className={styles.error} role="alert">
          {formError}
        </p>
      ) : null}
      <Field
        label="Senha atual"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword}
      />
      <Field label="Nova senha" name="password" type="password" autoComplete="new-password" error={errors.password} />
      <Field
        label="Repita a nova senha"
        name="passwordConfirmation"
        type="password"
        autoComplete="new-password"
        error={errors.passwordConfirmation}
      />
      <button type="submit" className={styles.submit} disabled={submitting}>
        Trocar senha
      </button>
    </form>
  );
}
