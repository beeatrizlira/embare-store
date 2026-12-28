import type { OrderAction } from './types';

export type ButtonVariant = 'default' | 'secondary' | 'danger-light';

export interface ActionButton {
  action: OrderAction;
  label: string;
  path: 'label' | 'ship' | 'deliver' | 'review' | 'cancel';
  variant: ButtonVariant;
  needsConfirmation: boolean;
  needsTrackingCode: boolean;
  successMessage: string;
}

export const CANCEL_CONFIRMATION =
  'Cancelar este pedido? Se a cliente pagar depois, o pedido volta a ficar pago.';

export const CANCEL_CONFIRM_LABEL = 'Sim, cancelar';

const BUTTONS: Record<OrderAction, Omit<ActionButton, 'action'>> = {
  generateLabel: {
    label: 'Gerar etiqueta',
    path: 'label',
    variant: 'default',
    needsConfirmation: false,
    needsTrackingCode: false,
    successMessage: 'Etiqueta gerada.',
  },
  ship: {
    label: 'Marcar como enviado',
    path: 'ship',
    variant: 'default',
    needsConfirmation: false,
    needsTrackingCode: true,
    successMessage: 'Pedido marcado como enviado.',
  },
  deliver: {
    label: 'Marcar como entregue',
    path: 'deliver',
    variant: 'default',
    needsConfirmation: false,
    needsTrackingCode: false,
    successMessage: 'Pedido marcado como entregue.',
  },
  markReviewed: {
    label: 'Marcar como revisado',
    path: 'review',
    variant: 'secondary',
    needsConfirmation: false,
    needsTrackingCode: false,
    successMessage: 'Pedido marcado como revisado.',
  },
  cancel: {
    label: 'Cancelar pedido',
    path: 'cancel',
    variant: 'danger-light',
    needsConfirmation: true,
    needsTrackingCode: false,
    successMessage: 'Pedido cancelado.',
  },
};

export function actionButtons(actions: readonly string[]): ActionButton[] {
  return actions
    .filter((action): action is OrderAction => Object.prototype.hasOwnProperty.call(BUTTONS, action))
    .map((action) => ({ action, ...BUTTONS[action] }));
}
