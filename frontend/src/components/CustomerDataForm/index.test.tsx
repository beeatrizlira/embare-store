import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CustomerDataForm from '.';

const VALID_CPF = '529.982.247-25';

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function fillAndSubmit() {
  await userEvent.type(screen.getByLabelText('Nome completo'), 'Maria Silva');
  await userEvent.type(screen.getByLabelText('CPF'), VALID_CPF);
  await userEvent.type(screen.getByLabelText('Telefone'), '11999999999');
  await userEvent.click(screen.getByRole('button', { name: 'Continuar para endereço' }));
}

describe('CustomerDataForm', () => {
  it('segue para o endereço sem nenhuma requisição quando não há cliente logada', async () => {
    const onSubmit = vi.fn();
    render(<CustomerDataForm onSubmit={onSubmit} />);

    await fillAndSubmit();

    expect(onSubmit).toHaveBeenCalledWith({ name: 'Maria Silva', cpf: VALID_CPF, phone: '(11) 99999-9999' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com os dados da conta vem preenchido e segue sem gravar o perfil (quem grava é /api/checkout)', async () => {
    const onSubmit = vi.fn();
    render(
      <CustomerDataForm
        onSubmit={onSubmit}
        initialValue={{ name: 'Maria Silva', cpf: VALID_CPF, phone: '(11) 99999-9999' }}
      />,
    );

    expect(screen.getByLabelText('Nome completo')).toHaveValue('Maria Silva');
    expect(screen.getByLabelText('CPF')).toHaveValue(VALID_CPF);
    expect(screen.getByLabelText('Telefone')).toHaveValue('(11) 99999-9999');
    await userEvent.click(screen.getByRole('button', { name: 'Continuar para endereço' }));

    expect(onSubmit).toHaveBeenCalledWith({ name: 'Maria Silva', cpf: VALID_CPF, phone: '(11) 99999-9999' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('CustomerDataForm com erros', () => {
  it('ao enviar vazio marca os campos inválidos, liga cada um à sua mensagem e foca o primeiro', async () => {
    render(<CustomerDataForm onSubmit={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Continuar para endereço' }));

    const name = screen.getByLabelText('Nome completo');
    await vi.waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription('Informe seu nome completo.');
    expect(screen.getByLabelText('CPF')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('CPF')).toHaveAccessibleDescription('Informe um CPF válido.');
    expect(screen.getByLabelText('Telefone')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Telefone')).toHaveAccessibleDescription('Informe um telefone válido com DDD.');
  });

  it('com o nome certo e o CPF errado foca o CPF', async () => {
    render(<CustomerDataForm onSubmit={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('Nome completo'), 'Maria Silva');
    await userEvent.type(screen.getByLabelText('CPF'), '111.111.111-11');
    await userEvent.type(screen.getByLabelText('Telefone'), '11999999999');
    await userEvent.click(screen.getByRole('button', { name: 'Continuar para endereço' }));

    const cpf = screen.getByLabelText('CPF');
    await vi.waitFor(() => expect(cpf).toHaveFocus());
    expect(cpf).toHaveAttribute('aria-invalid', 'true');
    expect(cpf).toHaveAccessibleDescription('Informe um CPF válido.');
    expect(screen.getByLabelText('Nome completo')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('Nome completo')).not.toHaveAttribute('aria-describedby');
  });
});
