import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ProductNormalized } from '@/utils/normalizers/product';
import { useCartStore } from '@/store/cart';
import ProductDetail from '.';

function product(overrides: Partial<ProductNormalized> = {}): ProductNormalized {
  return {
    id: 1,
    documentId: 'a',
    name: 'Anel Sol',
    price: 100,
    salePrice: null,
    stock: 5,
    images: [],
    variants: [],
    ...overrides,
  };
}

function oldPrice(container: HTMLElement) {
  return container.querySelector('[class*="oldPrice"]');
}

beforeEach(() => {
  useCartStore.setState({ items: [] });
});

describe('ProductDetail', () => {
  it('destaca o preço promocional, risca o cheio e põe no carrinho o preço que o checkout cobra', async () => {
    const { container } = render(<ProductDetail product={product({ salePrice: 80 })} />);

    expect(screen.getByRole('strong')).toHaveTextContent('R$ 80,00');
    expect(oldPrice(container)).toHaveTextContent('R$ 100,00');

    await userEvent.click(screen.getByRole('button', { name: 'Adicionar ao carrinho' }));

    expect(useCartStore.getState().items[0].unitPrice).toBe(80);
  });

  it('não risca preço quando a promoção não é menor que o cheio', () => {
    const { container } = render(<ProductDetail product={product({ salePrice: 120 })} />);

    expect(screen.getByRole('strong')).toHaveTextContent('R$ 120,00');
    expect(oldPrice(container)).toBeNull();
  });

  it('usa a promoção da variante escolhida e risca o preço cheio da variante', async () => {
    const { container } = render(
      <ProductDetail
        product={product({
          salePrice: 70,
          variants: [{ id: 9, cor: 'dourado', price: 150, salePrice: 130, stock: 2, images: [] }],
        })}
      />,
    );

    expect(screen.getByRole('strong')).toHaveTextContent('R$ 130,00');
    expect(oldPrice(container)).toHaveTextContent('R$ 150,00');

    await userEvent.click(screen.getByRole('button', { name: 'Adicionar ao carrinho' }));

    expect(useCartStore.getState().items[0]).toMatchObject({ variantId: 9, unitPrice: 130 });
  });
});
