'use client';

import { useEffect, useId } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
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
import { useFocusFirstError } from '@/components/AccountForm/useFocusFirstError';
import { errorMessageId, fieldErrorAttributes } from '@/utils/fieldErrorAttributes';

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
  const idPrefix = useId();
  const fieldId = (name: keyof AddressFormValues) => `${idPrefix}-${name}`;
  const { formRef, focusFirstError } = useFocusFirstError();
  const {
    control,
    register,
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

  const zipcode = useWatch({ control, name: 'zipcode' });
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
    <form
      ref={formRef}
      className={styles.form}
      onSubmit={handleSubmit(submit, focusFirstError)}
    >
      <div className={styles.grid}>
        <div className={styles.field}>
          <label htmlFor={fieldId('zipcode')}>CEP</label>
          <Controller
            name="zipcode"
            control={control}
            render={({ field }) => (
              <input
                id={fieldId('zipcode')}
                type="text"
                placeholder="00000-000"
                autoComplete="postal-code"
                inputMode="numeric"
                aria-invalid={errors.zipcode ? true : undefined}
                aria-describedby={
                  !loading && (error || errors.zipcode)
                    ? errorMessageId(fieldId('zipcode'))
                    : undefined
                }
                value={field.value}
                onBlur={field.onBlur}
                onChange={(event) =>
                  field.onChange(formatZipcode(event.target.value))
                }
              />
            )}
          />
          {loading ? <small>Buscando endereco...</small> : null}
          {!loading && error ? (
            <small id={errorMessageId(fieldId('zipcode'))}>{error}</small>
          ) : null}
          {!loading && !error && errors.zipcode ? (
            <small id={errorMessageId(fieldId('zipcode'))}>{errors.zipcode.message}</small>
          ) : null}
        </div>

        <div className={styles.field}>
          <label htmlFor={fieldId('street')}>Logradouro</label>
          <input
            id={fieldId('street')}
            type="text"
            placeholder="Rua, avenida, etc."
            autoComplete="address-line1"
            {...fieldErrorAttributes(fieldId('street'), errors.street?.message)}
            {...register('street')}
          />
          {errors.street ? (
            <small id={errorMessageId(fieldId('street'))}>{errors.street.message}</small>
          ) : null}
        </div>

        <div className={styles.row}>
          <div className={styles.field}>
            <label htmlFor={fieldId('number')}>Numero</label>
            <input
              id={fieldId('number')}
              type="text"
              placeholder="123"
              autoComplete="address-line2"
              {...fieldErrorAttributes(fieldId('number'), errors.number?.message)}
              {...register('number')}
            />
            {errors.number ? (
              <small id={errorMessageId(fieldId('number'))}>{errors.number.message}</small>
            ) : null}
          </div>

          <div className={styles.field}>
            <label htmlFor={fieldId('complement')}>Complemento</label>
            <input
              id={fieldId('complement')}
              type="text"
              placeholder="Apto, bloco, referencia"
              autoComplete="address-line2"
              {...register('complement')}
            />
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor={fieldId('neighborhood')}>Bairro</label>
          <input
            id={fieldId('neighborhood')}
            type="text"
            placeholder="Bairro"
            autoComplete="address-level3"
            {...fieldErrorAttributes(fieldId('neighborhood'), errors.neighborhood?.message)}
            {...register('neighborhood')}
          />
          {errors.neighborhood ? (
            <small id={errorMessageId(fieldId('neighborhood'))}>
              {errors.neighborhood.message}
            </small>
          ) : null}
        </div>

        <div className={styles.row}>
          <div className={styles.field}>
            <label htmlFor={fieldId('city')}>Cidade</label>
            <input
              id={fieldId('city')}
              type="text"
              placeholder="Cidade"
              autoComplete="address-level2"
              {...fieldErrorAttributes(fieldId('city'), errors.city?.message)}
              {...register('city')}
            />
            {errors.city ? (
              <small id={errorMessageId(fieldId('city'))}>{errors.city.message}</small>
            ) : null}
          </div>

          <div className={styles.field}>
            <label htmlFor={fieldId('state')}>UF</label>
            <Controller
              name="state"
              control={control}
              render={({ field }) => (
                <input
                  id={fieldId('state')}
                  type="text"
                  placeholder="SP"
                  autoComplete="address-level1"
                  {...fieldErrorAttributes(fieldId('state'), errors.state?.message)}
                  value={field.value}
                  onBlur={field.onBlur}
                  onChange={(event) =>
                    field.onChange(formatState(event.target.value))
                  }
                />
              )}
            />
            {errors.state ? (
              <small id={errorMessageId(fieldId('state'))}>{errors.state.message}</small>
            ) : null}
          </div>
        </div>
      </div>

      <button type="submit" className={styles.submit} disabled={isSubmitting}>
        {isSubmitting ? 'Salvando...' : 'Continuar para frete'}
      </button>
    </form>
  );
}
