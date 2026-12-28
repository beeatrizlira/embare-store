'use client';

import { useEffect, useId } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import styles from './styles.module.scss';
import { useCpfValidation } from '@/hooks/useCpfValidation';
import { formatCpf, formatPhone, onlyDigits } from '@/utils/checkoutMasks';
import type { CheckoutCustomerData } from '@/components/CheckoutFlow/types';
import { useFocusFirstError } from '@/components/AccountForm/useFocusFirstError';
import { errorMessageId, fieldErrorAttributes } from '@/utils/fieldErrorAttributes';

interface CustomerDataFormProps {
  initialValue?: CheckoutCustomerData | null;
  onSubmit: (value: CheckoutCustomerData) => void | Promise<void>;
}

interface CustomerFormValues {
  name: string;
  cpf: string;
  phone: string;
}

export default function CustomerDataForm({
  initialValue,
  onSubmit,
}: CustomerDataFormProps) {
  const validateCpf = useCpfValidation();
  const idPrefix = useId();
  const nameId = `${idPrefix}-name`;
  const cpfId = `${idPrefix}-cpf`;
  const phoneId = `${idPrefix}-phone`;
  const { formRef, focusFirstError } = useFocusFirstError();
  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(3, 'Informe seu nome completo.'),
    cpf: z
      .string()
      .trim()
      .refine((value) => validateCpf(value), 'Informe um CPF valido.'),
    phone: z
      .string()
      .trim()
      .refine(
        (value) => {
          const digits = onlyDigits(value);
          return digits.length === 10 || digits.length === 11;
        },
        'Informe um telefone valido com DDD.',
      ),
  });

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: {
      name: initialValue?.name ?? '',
      cpf: initialValue?.cpf ?? '',
      phone: initialValue?.phone ?? '',
    },
  });

  useEffect(() => {
    reset({
      name: initialValue?.name ?? '',
      cpf: initialValue?.cpf ?? '',
      phone: initialValue?.phone ?? '',
    });
  }, [initialValue, reset]);

  async function submit(values: CustomerFormValues) {
    await onSubmit({
      name: values.name.trim(),
      cpf: values.cpf.trim(),
      phone: values.phone.trim(),
    });
  }

  return (
    <form
      ref={formRef}
      className={styles.form}
      onSubmit={handleSubmit(submit, focusFirstError)}
    >
      <div className={styles.grid}>
        <div className={styles.field}>
          <label htmlFor={nameId}>Nome completo</label>
          <input
            id={nameId}
            type="text"
            placeholder="Nome e sobrenome"
            autoComplete="name"
            {...fieldErrorAttributes(nameId, errors.name?.message)}
            {...register('name')}
          />
          {errors.name ? <small id={errorMessageId(nameId)}>{errors.name.message}</small> : null}
        </div>

        <div className={styles.field}>
          <label htmlFor={cpfId}>CPF</label>
          <Controller
            name="cpf"
            control={control}
            render={({ field }) => (
              <input
                id={cpfId}
                type="text"
                placeholder="000.000.000-00"
                autoComplete="off"
                inputMode="numeric"
                {...fieldErrorAttributes(cpfId, errors.cpf?.message)}
                value={field.value}
                onBlur={field.onBlur}
                onChange={(event) => field.onChange(formatCpf(event.target.value))}
              />
            )}
          />
          {errors.cpf ? <small id={errorMessageId(cpfId)}>{errors.cpf.message}</small> : null}
        </div>

        <div className={styles.field}>
          <label htmlFor={phoneId}>Telefone</label>
          <Controller
            name="phone"
            control={control}
            render={({ field }) => (
              <input
                id={phoneId}
                type="tel"
                placeholder="(11) 99999-9999"
                autoComplete="tel"
                inputMode="tel"
                {...fieldErrorAttributes(phoneId, errors.phone?.message)}
                value={field.value}
                onBlur={field.onBlur}
                onChange={(event) => field.onChange(formatPhone(event.target.value))}
              />
            )}
          />
          {errors.phone ? <small id={errorMessageId(phoneId)}>{errors.phone.message}</small> : null}
        </div>
      </div>

      <button type="submit" className={styles.submit} disabled={isSubmitting}>
        {isSubmitting ? 'Salvando...' : 'Continuar para endereco'}
      </button>
    </form>
  );
}
