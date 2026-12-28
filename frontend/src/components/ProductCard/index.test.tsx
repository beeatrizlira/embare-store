import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ProductCard from '.';

function renderCard(price: number, salePrice: number | null) {
  const { container } = render(
    <ProductCard documentId="a" name="Anel Sol" description="" images={[]} price={price} salePrice={salePrice} />,
  );
  return container;
}

describe('ProductCard', () => {
  it('destaca o preço promocional e risca o preço cheio quando há promoção menor', () => {
    const container = renderCard(100, 80);

    expect(screen.getByRole('strong')).toHaveTextContent('R$ 80,00');
    expect(container.querySelector('[class*="oldPrice"]')).toHaveTextContent('R$ 100,00');
  });

  it('destaca o preço cheio e não risca nada sem promoção', () => {
    const container = renderCard(100, null);

    expect(screen.getByRole('strong')).toHaveTextContent('R$ 100,00');
    expect(container.querySelector('[class*="oldPrice"]')).toBeNull();
  });

  it('não risca preço quando a promoção não é menor que o preço cheio', () => {
    const container = renderCard(100, 120);

    expect(screen.getByRole('strong')).toHaveTextContent('R$ 120,00');
    expect(container.querySelector('[class*="oldPrice"]')).toBeNull();
  });
});
