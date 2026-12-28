'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import Field from '@/components/AccountForm/Field';
import { useFocusFirstError } from '@/components/AccountForm/useFocusFirstError';
import styles from '@/components/AccountForm/form.module.scss';
import { postAccount } from '@/services/account/client';
import { errorMessage } from '@/services/account/messages';
import { hasErrors, toFieldMessages, validateRegistration, type FormErrors } from '@/services/account/validation';

export default function RegisterForm() {
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [emailTaken, setEmailTaken] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { formRef, focusFirstError } = useFocusFirstError();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values = {
      name: String(data.get('name') ?? ''),
      email: String(data.get('email') ?? ''),
      password: String(data.get('password') ?? ''),
    };

    setFormError(null);
    setEmailTaken(false);
    const fieldErrors = validateRegistration(values);
    setErrors(fieldErrors);
    if (hasErrors(fieldErrors)) {
      focusFirstError();
      return;
    }

    setSubmitting(true);
    const result = await postAccount('cadastro', values);
    setSubmitting(false);

    if (result.ok) {
      setSentTo(values.email.trim());
    } else if (result.error === 'email_taken') {
      setEmailTaken(true);
    } else if (result.fields) {
      setErrors(toFieldMessages(result.fields));
      focusFirstError();
    } else {
      setFormError(errorMessage(result.error));
    }
  }

  if (sentTo) {
    return (
      <p className={styles.notice} role="status">
        Enviamos um link de confirmação para {sentTo}. Abra o e-mail para ativar sua conta.
      </p>
    );
  }

  return (
    <form ref={formRef} className={styles.form} onSubmit={handleSubmit} noValidate>
      {emailTaken ? (
        <div className={styles.error} role="alert">
          <p>{errorMessage('email_taken')}</p>
          <p className={styles.links}>
            <Link href="/entrar">Entrar com este e-mail</Link>
            <Link href="/esqueci-senha">Recuperar a senha</Link>
          </p>
        </div>
      ) : null}
      {formError ? (
        <p className={styles.error} role="alert">
          {formError}
        </p>
      ) : null}
      <Field label="Nome" name="name" autoComplete="name" error={errors.name} />
      <Field label="E-mail" name="email" type="email" autoComplete="email" error={errors.email} />
      <Field label="Senha" name="password" type="password" autoComplete="new-password" error={errors.password} />
      <p className={styles.text}>
        Ao criar sua conta, você concorda com os <Link href="/termos-e-condicoes">Termos e Condições</Link> e a{' '}
        <Link href="/politica-de-privacidade">Política de Privacidade</Link>.
      </p>
      <button type="submit" className={styles.submit} disabled={submitting}>
        Criar conta
      </button>
      <p className={styles.text}>
        Já tem conta? <Link href="/entrar">Entrar</Link>
      </p>
    </form>
  );
}
