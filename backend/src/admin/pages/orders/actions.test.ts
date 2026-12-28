import { describe, expect, it } from 'vitest';
import { CANCEL_CONFIRMATION, CANCEL_CONFIRM_LABEL, actionButtons } from './actions';

describe('PED-18: botões das ações', () => {
  it('só gera botões para as ações recebidas, na ordem recebida', () => {
    expect(actionButtons(['ship', 'generateLabel']).map((button) => button.action)).toEqual(['ship', 'generateLabel']);
    expect(actionButtons([])).toEqual([]);
  });

  it('ignora ação desconhecida', () => {
    expect(actionButtons(['refund', 'deliver', 'toString']).map((button) => button.action)).toEqual(['deliver']);
  });

  it('usa os rótulos e caminhos de cada ação', () => {
    const buttons = actionButtons(['generateLabel', 'ship', 'deliver', 'markReviewed', 'cancel']);

    expect(buttons.map((button) => [button.label, button.path])).toEqual([
      ['Gerar etiqueta', 'label'],
      ['Marcar como enviado', 'ship'],
      ['Marcar como entregue', 'deliver'],
      ['Marcar como revisado', 'review'],
      ['Cancelar pedido', 'cancel'],
    ]);
  });

  it('PED-31: só "Cancelar pedido" pede confirmação e usa a variante de perigo', () => {
    const buttons = actionButtons(['generateLabel', 'ship', 'deliver', 'markReviewed', 'cancel']);

    expect(buttons.filter((button) => button.needsConfirmation).map((button) => button.action)).toEqual(['cancel']);
    expect(buttons.find((button) => button.action === 'cancel')?.variant).toBe('danger-light');
    expect(CANCEL_CONFIRMATION).toContain('Se a cliente pagar depois, o pedido volta a ficar pago.');
  });

  it('PED-31: o botão que confirma o cancelamento fala português', () => {
    expect(CANCEL_CONFIRM_LABEL).toBe('Sim, cancelar');
  });

  it('só "Marcar como enviado" pede o código de rastreio', () => {
    const buttons = actionButtons(['generateLabel', 'ship', 'deliver', 'markReviewed', 'cancel']);

    expect(buttons.filter((button) => button.needsTrackingCode).map((button) => button.action)).toEqual(['ship']);
  });

  it('PED-54/PED-63: mensagem de sucesso em português para cada ação', () => {
    expect(actionButtons(['generateLabel', 'ship', 'deliver', 'markReviewed', 'cancel']).map((button) => button.successMessage)).toEqual([
      'Etiqueta gerada.',
      'Pedido marcado como enviado.',
      'Pedido marcado como entregue.',
      'Pedido marcado como revisado.',
      'Pedido cancelado.',
    ]);
  });
});
