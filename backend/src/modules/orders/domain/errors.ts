export type LabelStage = 'createCart' | 'findCart' | 'purchase' | 'generate' | 'print';

export class OrderAdminError extends Error {
  constructor(readonly publicMessage: string) {
    super(publicMessage);
    this.name = new.target.name;
  }
}

export class OrderNotFoundError extends OrderAdminError {
  constructor() {
    super('Pedido não encontrado.');
  }
}

export class InvalidOrderInputError extends OrderAdminError {}

export class ActionNotAllowedError extends OrderAdminError {}

export class OrderChangedError extends OrderAdminError {
  constructor() {
    super('O pedido foi alterado enquanto você olhava. Recarregue a página e confira.');
  }
}

export class LabelInProgressError extends OrderAdminError {
  constructor() {
    super('A etiqueta já está sendo gerada. Aguarde um minuto e recarregue a página.');
  }
}

export class LabelCanceledError extends OrderAdminError {
  constructor() {
    super('A etiqueta deste pedido foi cancelada no Melhor Envio. Gere uma nova pelo painel do Melhor Envio.');
  }
}

export class LabelDataMissingError extends OrderAdminError {
  constructor() {
    super('Faltam dados do frete, do endereço ou dos produtos (peso e medidas) para gerar a etiqueta.');
  }
}

const LABEL_FAILURE_MESSAGES: Record<LabelStage, string> = {
  createCart: 'Não foi possível criar o envio no Melhor Envio. Tente de novo em alguns minutos.',
  findCart: 'Não foi possível conferir a etiqueta no Melhor Envio. Tente de novo em alguns minutos.',
  purchase:
    'O Melhor Envio não concluiu a compra da etiqueta. Confira o saldo da carteira no Melhor Envio e tente de novo.',
  generate:
    'A etiqueta já foi comprada, mas o Melhor Envio não liberou o arquivo. Tente de novo em alguns minutos; ela não será comprada outra vez.',
  print:
    'A etiqueta já foi comprada, mas o Melhor Envio não liberou o arquivo. Tente de novo em alguns minutos; ela não será comprada outra vez.',
};

export class LabelFailedError extends OrderAdminError {
  constructor(readonly stage: LabelStage) {
    super(LABEL_FAILURE_MESSAGES[stage]);
  }
}
