import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AddressForm from '.';

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ logradouro: 'Praça da Sé', bairro: 'Sé', localidade: 'São Paulo', uf: 'SP' }),
        { status: 200 },
      ),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const submitButton = () => screen.getByRole('button', { name: 'Continuar para frete' });

describe('AddressForm com erros', () => {
  it('ao enviar vazio marca os campos inválidos, liga cada um à sua mensagem e foca o CEP', async () => {
    render(<AddressForm onSubmit={vi.fn()} />);

    await userEvent.click(submitButton());

    const zipcode = screen.getByLabelText('CEP');
    await vi.waitFor(() => expect(zipcode).toHaveFocus());
    expect(zipcode).toHaveAttribute('aria-invalid', 'true');
    expect(zipcode).toHaveAccessibleDescription('Informe um CEP válido.');
    const expected: Array<[string, string]> = [
      ['Logradouro', 'Informe o logradouro.'],
      ['Número', 'Informe o número.'],
      ['Bairro', 'Informe o bairro.'],
      ['Cidade', 'Informe a cidade.'],
      ['UF', 'Informe a UF com 2 letras.'],
    ];
    for (const [label, message] of expected) {
      expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message);
    }
    expect(screen.getByLabelText('Complemento')).not.toHaveAttribute('aria-invalid');
  });

  it('com o endereço do CEP preenchido e sem número foca o número', async () => {
    const onSubmit = vi.fn();
    render(<AddressForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('CEP'), '01001000');
    await vi.waitFor(() => expect(screen.getByLabelText('Logradouro')).toHaveValue('Praça da Sé'));
    await userEvent.click(submitButton());

    const number = screen.getByLabelText('Número');
    await vi.waitFor(() => expect(number).toHaveFocus());
    expect(number).toHaveAttribute('aria-invalid', 'true');
    expect(number).toHaveAccessibleDescription('Informe o número.');
    expect(screen.getByLabelText('CEP')).not.toHaveAttribute('aria-invalid');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('com tudo certo envia o endereço', async () => {
    const onSubmit = vi.fn();
    render(<AddressForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText('CEP'), '01001000');
    await vi.waitFor(() => expect(screen.getByLabelText('UF')).toHaveValue('SP'));
    await userEvent.type(screen.getByLabelText('Número'), '100');
    await userEvent.click(submitButton());

    expect(onSubmit).toHaveBeenCalledWith({
      zipcode: '01001-000',
      street: 'Praça da Sé',
      number: '100',
      complement: '',
      neighborhood: 'Sé',
      city: 'São Paulo',
      state: 'SP',
    });
  });
});
