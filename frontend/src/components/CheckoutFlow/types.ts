import type { PaymentMethod } from '@/services/Strapi/Checkout';
import type { ShippingOption } from '@/services/Strapi/Shipping';

export interface CheckoutCustomerData {
  name: string;
  cpf: string;
  phone: string;
}

export interface CheckoutAddressData {
  zipcode: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface CheckoutOrderItem {
  productId: number;
  quantity: number;
}

export interface CheckoutFlowState {
  customer: CheckoutCustomerData | null;
  address: CheckoutAddressData | null;
  shipping: ShippingOption | null;
  paymentMethod: PaymentMethod | null;
}

export interface CheckoutFlowSubmitData {
  customer: CheckoutCustomerData;
  address: CheckoutAddressData;
  shipping: ShippingOption;
  paymentMethod: PaymentMethod;
}
