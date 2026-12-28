import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import CartDrawer from '.';
import { useCartStore } from '@/store/cart';

function Harness() {
  const openDrawer = useCartStore((state) => state.openDrawer);
  return (
    <>
      <button type="button" aria-label="Abrir sacola" onClick={openDrawer} />
      <a href="/fora">Fora</a>
      <CartDrawer />
    </>
  );
}

afterEach(() => {
  useCartStore.setState({ drawerOpen: false });
});

async function openCart() {
  const user = userEvent.setup();
  render(<Harness />);
  const opener = screen.getByRole('button', { name: 'Abrir sacola' });
  await user.click(opener);
  return { user, opener, dialog: screen.getByRole('dialog', { name: 'Sacola' }) };
}

describe('CartDrawer como diálogo modal', () => {
  it('abre como diálogo modal nomeado e leva o foco para dentro', async () => {
    const { dialog } = await openCart();

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it('Tab e Shift+Tab não saem da sacola', async () => {
    const { user, dialog } = await openCart();

    for (let i = 0; i < 6; i += 1) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    for (let i = 0; i < 6; i += 1) {
      await user.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it('Esc fecha a sacola e devolve o foco ao botão que abriu', async () => {
    const { user, opener } = await openCart();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('"Continuar comprando" fecha a sacola e devolve o foco ao botão que abriu', async () => {
    const { user, opener } = await openCart();

    await user.click(screen.getByRole('button', { name: 'Continuar comprando' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
