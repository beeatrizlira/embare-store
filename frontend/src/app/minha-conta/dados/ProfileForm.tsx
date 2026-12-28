'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import Field from '@/components/AccountForm/Field';
import { useFocusFirstError } from '@/components/AccountForm/useFocusFirstError';
import styles from '@/components/AccountForm/form.module.scss';
import { useCpfValidation } from '@/hooks/useCpfValidation';
import { putAccount } from '@/services/account/client';
import { errorMessage, GENERIC_ERROR_MESSAGE } from '@/services/account/messages';
import type { AccountProfile } from '@/services/account/profile';
import {
  hasErrors,
  toFieldMessages,
  validateProfile,
  type FormErrors,
  type ProfileFormValues,
} from '@/services/account/validation';
import { formatCpf, formatPhone, formatState, formatZipcode, onlyDigits } from '@/utils/checkoutMasks';

interface ProfileFormProps {
  profile: AccountProfile;
}

const MASKS: Partial<Record<keyof ProfileFormValues, (value: string) => string>> = {
  cpf: formatCpf,
  phone: formatPhone,
  zipcode: formatZipcode,
  state: formatState,
};

function initialValues(profile: AccountProfile): ProfileFormValues {
  const address = profile.shippingAddress;
  return {
    fullName: profile.fullName,
    cpf: formatCpf(profile.cpf),
    phone: formatPhone(profile.phone),
    zipcode: formatZipcode(address?.zipcode ?? ''),
    street: address?.street ?? '',
    number: address?.number ?? '',
    complement: address?.complement ?? '',
    neighborhood: address?.neighborhood ?? '',
    city: address?.city ?? '',
    state: address?.state ?? '',
  };
}

function toProfileBody(values: ProfileFormValues) {
  return {
    fullName: values.fullName.trim(),
    phone: onlyDigits(values.phone),
    cpf: onlyDigits(values.cpf),
    shippingAddress: {
      zipcode: onlyDigits(values.zipcode),
      street: values.street.trim(),
      number: values.number.trim(),
      complement: values.complement.trim(),
      neighborhood: values.neighborhood.trim(),
      city: values.city.trim(),
      state: values.state.trim().toUpperCase(),
    },
  };
}

export default function ProfileForm({ profile }: ProfileFormProps) {
  const isValidCpf = useCpfValidation();
  const [values, setValues] = useState(() => initialValues(profile));
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { formRef, focusFirstError } = useFocusFirstError();

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const name = event.target.name as keyof ProfileFormValues;
    const mask = MASKS[name];
    setValues((current) => ({ ...current, [name]: mask ? mask(event.target.value) : event.target.value }));
  }

  function showFieldErrors(fieldErrors: FormErrors) {
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).some((field) => field in values)) focusFirstError();
    else setFormError(GENERIC_ERROR_MESSAGE);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setSaved(false);

    const fieldErrors = validateProfile(values, isValidCpf);
    setErrors(fieldErrors);
    if (hasErrors(fieldErrors)) {
      focusFirstError();
      return;
    }

    setSubmitting(true);
    const result = await putAccount('perfil', toProfileBody(values));
    setSubmitting(false);

    if (result.ok) setSaved(true);
    else if (result.error === 'cpf_taken') showFieldErrors({ cpf: errorMessage('cpf_taken') });
    else if (result.fields) showFieldErrors(toFieldMessages(result.fields));
    else setFormError(errorMessage(result.error));
  }

  function field(name: keyof ProfileFormValues, label: string, autoComplete: string, inputMode?: 'numeric' | 'tel') {
    return (
      <Field
        label={label}
        name={name}
        autoComplete={autoComplete}
        inputMode={inputMode}
        value={values[name]}
        onChange={handleChange}
        error={errors[name]}
      />
    );
  }

  return (
    <form ref={formRef} className={styles.form} onSubmit={handleSubmit} noValidate>
      <p className={styles.text}>
        E-mail: <strong>{profile.email}</strong>
      </p>
      {saved ? (
        <p className={styles.notice} role="status">
          Dados salvos.
        </p>
      ) : null}
      {formError ? (
        <p className={styles.error} role="alert">
          {formError}
        </p>
      ) : null}
      {field('fullName', 'Nome completo', 'name')}
      {field('cpf', 'CPF', 'off', 'numeric')}
      {field('phone', 'Telefone', 'tel', 'tel')}
      {field('zipcode', 'CEP', 'postal-code', 'numeric')}
      {field('street', 'Logradouro', 'address-line1')}
      {field('number', 'Número', 'address-line2')}
      {field('complement', 'Complemento', 'address-line2')}
      {field('neighborhood', 'Bairro', 'address-level3')}
      {field('city', 'Cidade', 'address-level2')}
      {field('state', 'UF', 'address-level1')}
      <button type="submit" className={styles.submit} disabled={submitting}>
        Salvar dados
      </button>
    </form>
  );
}
