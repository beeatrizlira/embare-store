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
  await userEvent.click(screen.getByRole('button', { name: 'Continuar para endereco' }));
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
    await userEvent.click(screen.getByRole('button', { name: 'Continuar para endereco' }));

    expect(onSubmit).toHaveBeenCalledWith({ name: 'Maria Silva', cpf: VALID_CPF, phone: '(11) 99999-9999' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
