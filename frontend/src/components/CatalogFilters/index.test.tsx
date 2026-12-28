import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import CatalogFilters, { type CatalogFilterSection } from '.';

const searchParams = new URLSearchParams();
const router = { replace: vi.fn() };

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/busca',
  useSearchParams: () => searchParams,
}));

const sections: CatalogFilterSection[] = [
  {
    id: 'material',
    title: 'Material',
    paramKey: 'material',
    options: [
      { value: 'prata', label: 'Prata' },
      { value: 'ouro', label: 'Ouro' },
    ],
  },
];

async function openFilters() {
  const user = userEvent.setup();
  render(<CatalogFilters sections={sections} />);
  const opener = screen.getByRole('button', { name: 'Filtros' });
  await user.click(opener);
  return { user, opener, dialog: screen.getByRole('dialog', { name: 'Filtros' }) };
}

describe('filtros do catálogo no celular como diálogo modal', () => {
  it('abre como diálogo modal nomeado pelo título e leva o foco para dentro', async () => {
    const { dialog } = await openFilters();

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it('Tab e Shift+Tab não saem do painel de filtros', async () => {
    const { user, dialog } = await openFilters();

    for (let i = 0; i < 10; i += 1) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    for (let i = 0; i < 10; i += 1) {
      await user.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it('Esc fecha os filtros e devolve o foco ao botão que abriu', async () => {
    const { user, opener } = await openFilters();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('"Aplicar" fecha os filtros e devolve o foco ao botão que abriu', async () => {
    const { user, opener } = await openFilters();

    await user.click(screen.getByRole('button', { name: 'Aplicar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
