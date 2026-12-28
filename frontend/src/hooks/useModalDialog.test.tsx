import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useModalDialog } from './useModalDialog';

function SampleDialog() {
  const [open, setOpen] = useState(false);
  const dialogRef = useModalDialog<HTMLDivElement>(open, () => setOpen(false));

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir
      </button>
      <button type="button">Fora</button>
      {open && (
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Exemplo">
          <button type="button">Primeiro</button>
          <a href="/meio">Meio</a>
          <button type="button" onClick={() => setOpen(false)}>
            Último
          </button>
        </div>
      )}
    </>
  );
}

async function openDialog() {
  const user = userEvent.setup();
  render(<SampleDialog />);
  const opener = screen.getByRole('button', { name: 'Abrir' });
  await user.click(opener);
  return { user, opener };
}

describe('useModalDialog', () => {
  it('ao abrir leva o foco para o primeiro elemento do painel e trava a rolagem da página', async () => {
    await openDialog();

    expect(screen.getByRole('button', { name: 'Primeiro' })).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('Tab no último elemento volta ao primeiro e Shift+Tab no primeiro vai ao último', async () => {
    const { user } = await openDialog();

    await user.tab();
    expect(screen.getByRole('link', { name: 'Meio' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Último' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Primeiro' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Último' })).toHaveFocus();
  });

  it('o foco nunca sai do painel enquanto ele está aberto', async () => {
    const { user } = await openDialog();
    const dialog = screen.getByRole('dialog', { name: 'Exemplo' });

    for (let i = 0; i < 7; i += 1) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    for (let i = 0; i < 7; i += 1) {
      await user.tab({ shift: true });
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it('Esc fecha o painel, devolve o foco a quem abriu e libera a rolagem', async () => {
    const { user, opener } = await openDialog();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).toBe('');
  });

  it('fechar por um botão do painel também devolve o foco a quem abriu', async () => {
    const { user, opener } = await openDialog();

    await user.click(screen.getByRole('button', { name: 'Último' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
