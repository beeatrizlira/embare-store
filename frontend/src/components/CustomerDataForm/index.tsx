'use client';

import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import styles from './styles.module.scss';
import { useCpfValidation } from '@/hooks/useCpfValidation';
import { formatCpf, formatPhone, onlyDigits } from '@/utils/checkoutMasks';
import type { CheckoutCustomerData } from '@/components/CheckoutFlow/types';
import { updateCurrentCustomerProfile } from '@/services/Strapi/Customer';

interface CustomerDataFormProps {
  initialValue?: CheckoutCustomerData | null;
  hasCustomerSession?: boolean;
  onSubmit: (value: CheckoutCustomerData) => void | Promise<void>;
}

interface CustomerFormValues {
  name: string;
  cpf: string;
  phone: string;
}

export default function CustomerDataForm({
  initialValue,
  hasCustomerSession = false,
  onSubmit,
}: CustomerDataFormProps) {
  const validateCpf = useCpfValidation();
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
    const customerData = {
      name: values.name.trim(),
      cpf: values.cpf.trim(),
      phone: values.phone.trim(),
    };

    if (hasCustomerSession) {
      await updateCurrentCustomerProfile({
        fullName: customerData.name,
        cpf: onlyDigits(customerData.cpf),
        phone: onlyDigits(customerData.phone),
      });
    }

    await onSubmit(customerData);
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit(submit)}>
      <div className={styles.grid}>
        <label className={styles.field}>
          <span>Nome completo</span>
          <input
            type="text"
            placeholder="Nome e sobrenome"
            autoComplete="name"
            {...register('name')}
          />
          {errors.name ? <small>{errors.name.message}</small> : null}
        </label>

        <label className={styles.field}>
          <span>CPF</span>
          <Controller
            name="cpf"
            control={control}
            render={({ field }) => (
              <input
                type="text"
                placeholder="000.000.000-00"
                autoComplete="off"
                inputMode="numeric"
                value={field.value}
                onBlur={field.onBlur}
                onChange={(event) => field.onChange(formatCpf(event.target.value))}
              />
            )}
          />
          {errors.cpf ? <small>{errors.cpf.message}</small> : null}
        </label>

        <label className={styles.field}>
          <span>Telefone</span>
          <Controller
            name="phone"
            control={control}
            render={({ field }) => (
              <input
                type="tel"
                placeholder="(11) 99999-9999"
                autoComplete="tel"
                inputMode="tel"
                value={field.value}
                onBlur={field.onBlur}
                onChange={(event) => field.onChange(formatPhone(event.target.value))}
              />
            )}
          />
          {errors.phone ? <small>{errors.phone.message}</small> : null}
        </label>
      </div>

      <button type="submit" className={styles.submit} disabled={isSubmitting}>
        {isSubmitting ? 'Salvando...' : 'Continuar para endereco'}
      </button>
    </form>
  );
}
