import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import Sidebar from '.';

vi.mock('@/components/Search', () => ({ default: () => null }));

async function openMenu() {
  const user = userEvent.setup();
  render(<Sidebar />);
  const opener = screen.getByRole('button', { name: 'Abrir menu de navegação' });
  await user.click(opener);
  return { user, opener, dialog: screen.getByRole('dialog', { name: 'Menu de navegação' }) };
}

describe('menu lateral como diálogo modal', () => {
  it('abre como diálogo modal nomeado e leva o foco para dentro', async () => {
    const { dialog } = await openMenu();

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it('Tab e Shift+Tab não saem do menu', async () => {
    const { user, dialog, opener } = await openMenu();

    for (let i = 0; i < 20; i += 1) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
      expect(opener).not.toHaveFocus();
    }
    for (let i = 0; i < 20; i += 1) {
      await user.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it('Esc fecha o menu e devolve o foco ao botão que abriu', async () => {
    const { user, opener } = await openMenu();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('o botão de fechar devolve o foco ao botão que abriu', async () => {
    const { user, opener } = await openMenu();

    await user.click(screen.getByRole('button', { name: 'Fechar menu de navegação' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
