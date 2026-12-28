export interface ShippingAddress {
  zipcode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface AccountProfile {
  email: string;
  fullName: string;
  phone: string;
  cpf: string;
  shippingAddress: ShippingAddress | null;
}
