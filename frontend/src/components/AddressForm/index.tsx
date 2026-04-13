'use client';

import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import styles from './styles.module.scss';
import { useViaCep } from '@/hooks/useViaCep';
import {
  formatState,
  formatZipcode,
  onlyDigits,
} from '@/utils/checkoutMasks';
import type { CheckoutAddressData } from '@/components/CheckoutFlow/types';

interface AddressFormProps {
  initialValue?: CheckoutAddressData | null;
  onSubmit: (value: CheckoutAddressData) => void | Promise<void>;
}

interface AddressFormValues {
  zipcode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

const addressSchema = z.object({
  zipcode: z
    .string()
    .trim()
    .refine((value) => onlyDigits(value).length === 8, 'Informe um CEP valido.'),
  street: z.string().trim().min(2, 'Informe o logradouro.'),
  number: z.string().trim().min(1, 'Informe o numero.'),
  complement: z.string().trim(),
  neighborhood: z.string().trim().min(2, 'Informe o bairro.'),
  city: z.string().trim().min(2, 'Informe a cidade.'),
  state: z
    .string()
    .trim()
    .refine((value) => formatState(value).length === 2, 'Informe a UF com 2 letras.'),
});

export default function AddressForm({
  initialValue,
  onSubmit,
}: AddressFormProps) {
  const {
    control,
    register,
    watch,
    setValue,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    mode: 'onBlur',
    defaultValues: {
      zipcode: initialValue?.zipcode ?? '',
      street: initialValue?.street ?? '',
      number: initialValue?.number ?? '',
      complement: initialValue?.complement ?? '',
      neighborhood: initialValue?.neighborhood ?? '',
      city: initialValue?.city ?? '',
      state: initialValue?.state ?? '',
    },
  });

  useEffect(() => {
    reset({
      zipcode: initialValue?.zipcode ?? '',
      street: initialValue?.street ?? '',
      number: initialValue?.number ?? '',
      complement: initialValue?.complement ?? '',
      neighborhood: initialValue?.neighborhood ?? '',
      city: initialValue?.city ?? '',
      state: initialValue?.state ?? '',
    });
  }, [initialValue, reset]);

  const zipcode = watch('zipcode');
  const { address, loading, error } = useViaCep(zipcode);

  useEffect(() => {
    if (!address) return;

    setValue('street', address.street, { shouldValidate: true });
    setValue('neighborhood', address.neighborhood, { shouldValidate: true });
    setValue('city', address.city, { shouldValidate: true });
    setValue('state', address.state, { shouldValidate: true });
  }, [address, setValue]);

  async function submit(values: AddressFormValues) {
    await onSubmit({
      zipcode: values.zipcode.trim(),
      street: values.street.trim(),
      number: values.number.trim(),
      complement: values.complement.trim(),
      neighborhood: values.neighborhood.trim(),
      city: values.city.trim(),
      state: formatState(values.state),
    });
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit(submit)}>
      <div className={styles.grid}>
        <label className={styles.field}>
          <span>CEP</span>
          <Controller
            name="zipcode"
            control={control}
            render={({ field }) => (
              <input
                type="text"
                placeholder="00000-000"
                autoComplete="postal-code"
                inputMode="numeric"
                value={field.value}
                onBlur={field.onBlur}
                onChange={(event) =>
                  field.onChange(formatZipcode(event.target.value))
                }
              />
            )}
          />
          {loading ? <small>Buscando endereco...</small> : null}
          {!loading && error ? <small>{error}</small> : null}
          {!loading && !error && errors.zipcode ? (
            <small>{errors.zipcode.message}</small>
          ) : null}
        </label>

        <label className={styles.field}>
          <span>Logradouro</span>
          <input
            type="text"
            placeholder="Rua, avenida, etc."
            autoComplete="address-line1"
            {...register('street')}
          />
          {errors.street ? <small>{errors.street.message}</small> : null}
        </label>

        <div className={styles.row}>
          <label className={styles.field}>
            <span>Numero</span>
            <input
              type="text"
              placeholder="123"
              autoComplete="address-line2"
              {...register('number')}
            />
            {errors.number ? <small>{errors.number.message}</small> : null}
          </label>

          <label className={styles.field}>
            <span>Complemento</span>
            <input
              type="text"
              placeholder="Apto, bloco, referencia"
              autoComplete="address-line2"
              {...register('complement')}
            />
          </label>
        </div>

        <label className={styles.field}>
          <span>Bairro</span>
          <input
            type="text"
            placeholder="Bairro"
            autoComplete="address-level3"
            {...register('neighborhood')}
          />
          {errors.neighborhood ? (
            <small>{errors.neighborhood.message}</small>
          ) : null}
        </label>

        <div className={styles.row}>
          <label className={styles.field}>
            <span>Cidade</span>
            <input
              type="text"
              placeholder="Cidade"
              autoComplete="address-level2"
              {...register('city')}
            />
            {errors.city ? <small>{errors.city.message}</small> : null}
          </label>

          <label className={styles.field}>
            <span>UF</span>
            <Controller
              name="state"
              control={control}
              render={({ field }) => (
                <input
                  type="text"
                  placeholder="SP"
                  autoComplete="address-level1"
                  value={field.value}
                  onBlur={field.onBlur}
                  onChange={(event) =>
                    field.onChange(formatState(event.target.value))
                  }
                />
              )}
            />
            {errors.state ? <small>{errors.state.message}</small> : null}
          </label>
        </div>
      </div>

      <button type="submit" className={styles.submit} disabled={isSubmitting}>
        {isSubmitting ? 'Salvando...' : 'Continuar para frete'}
      </button>
    </form>
  );
}
