import type { Schema, Struct } from '@strapi/strapi';

export interface OrderOrderItem extends Struct.ComponentSchema {
  collectionName: 'components_order_order_items';
  info: {
    displayName: 'Pedido Item';
  };
  attributes: {
    lineTotal: Schema.Attribute.Decimal & Schema.Attribute.Required;
    metadata: Schema.Attribute.JSON;
    productId: Schema.Attribute.Integer;
    productName: Schema.Attribute.String & Schema.Attribute.Required;
    productSlug: Schema.Attribute.String;
    productVariantId: Schema.Attribute.Integer;
    quantity: Schema.Attribute.Integer & Schema.Attribute.Required;
    unitPrice: Schema.Attribute.Decimal & Schema.Attribute.Required;
    variantDescription: Schema.Attribute.String;
  };
}

export interface SharedFaqItem extends Struct.ComponentSchema {
  collectionName: 'components_shared_faq_items';
  info: {
    description: 'Pergunta e resposta da pagina de FAQ';
    displayName: 'FAQ Item';
  };
  attributes: {
    answer: Schema.Attribute.Text & Schema.Attribute.Required;
    isActive: Schema.Attribute.Boolean & Schema.Attribute.DefaultTo<true>;
    question: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

export interface UtilsCategoryFilter extends Struct.ComponentSchema {
  collectionName: 'components_filters_category_filters';
  info: {
    displayName: 'Filtro por Categoria';
  };
  attributes: {
    categories: Schema.Attribute.Relation<
      'manyToMany',
      'api::categoria.categoria'
    >;
    subcategories: Schema.Attribute.Relation<
      'manyToMany',
      'api::subcategoria.subcategoria'
    >;
  };
}

export interface UtilsManualProducts extends Struct.ComponentSchema {
  collectionName: 'components_filters_manual_products';
  info: {
    displayName: 'Produtos Manuais';
  };
  attributes: {
    products: Schema.Attribute.Relation<'manyToMany', 'api::produto.produto'>;
  };
}

export interface UtilsPriceRange extends Struct.ComponentSchema {
  collectionName: 'components_filters_price_ranges';
  info: {
    displayName: 'Filtro por Faixa de Pre\u00E7o';
  };
  attributes: {
    maxPrice: Schema.Attribute.Decimal & Schema.Attribute.Required;
    minPrice: Schema.Attribute.Decimal & Schema.Attribute.Required;
  };
}

declare module '@strapi/strapi' {
  export module Public {
    export interface ComponentSchemas {
      'order.order-item': OrderOrderItem;
      'shared.faq-item': SharedFaqItem;
      'utils.category-filter': UtilsCategoryFilter;
      'utils.manual-products': UtilsManualProducts;
      'utils.price-range': UtilsPriceRange;
    }
  }
}
