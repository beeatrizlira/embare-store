import { useState, type FormEvent } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import Field from './Field';
import { useFocusFirstError } from './useFocusFirstError';

describe('Field', () => {
  it('liga o rótulo ao campo e repassa as props do input', () => {
    render(<Field label="E-mail" name="email" type="email" autoComplete="email" />);

    const input = screen.getByLabelText('E-mail');
    expect(input).toHaveAttribute('name', 'email');
    expect(input).toHaveAttribute('type', 'email');
    expect(input).toHaveAttribute('autocomplete', 'email');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });

  it('com erro marca aria-invalid e aponta aria-describedby para a mensagem', () => {
    render(<Field label="Senha" name="password" error="A senha precisa ter pelo menos 8 caracteres." />);

    const input = screen.getByLabelText('Senha');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('A senha precisa ter pelo menos 8 caracteres.');
    const describedBy = input.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)).toHaveTextContent('A senha precisa ter pelo menos 8 caracteres.');
  });
});

function SampleForm() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { formRef, focusFirstError } = useFocusFirstError();

  function submit(event: FormEvent) {
    event.preventDefault();
    setErrors({ email: 'Informe um e-mail válido.', password: 'A senha precisa ter pelo menos 8 caracteres.' });
    focusFirstError();
  }

  return (
    <form ref={formRef} onSubmit={submit}>
      <Field label="Nome" name="name" error={errors.name} />
      <Field label="E-mail" name="email" error={errors.email} />
      <Field label="Senha" name="password" error={errors.password} />
      <button type="submit">Enviar</button>
    </form>
  );
}

describe('useFocusFirstError', () => {
  it('depois do envio com erro move o foco para o primeiro campo inválido', async () => {
    render(<SampleForm />);

    await userEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(screen.getByLabelText('E-mail')).toHaveFocus();
  });

  it('não move o foco antes do envio', () => {
    render(<SampleForm />);

    expect(document.body).toHaveFocus();
  });
});
