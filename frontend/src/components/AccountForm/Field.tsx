import { useId, type ComponentProps } from 'react';
import styles from './styles.module.scss';

interface FieldProps extends ComponentProps<'input'> {
  label: string;
  error?: string;
}

export default function Field({ label, error, id, ...inputProps }: FieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;

  return (
    <div className={styles.field}>
      <label htmlFor={inputId}>{label}</label>
      <input
        {...inputProps}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      {error ? <small id={errorId}>{error}</small> : null}
    </div>
  );
}
