const STRAPI_URL =
  process.env.NEXT_PUBLIC_STRAPI_URL || 'http://localhost:1337';

interface UpdateCustomerProfileInput {
  fullName: string;
  cpf: string;
  phone: string;
}

export async function updateCurrentCustomerProfile(
  input: UpdateCustomerProfileInput,
): Promise<boolean> {
  try {
    const response = await fetch(`${STRAPI_URL}/api/clientes/me`, {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    });

    if (response.status === 401 || response.status === 403) {
      return false;
    }

    return response.ok;
  } catch {
    return false;
  }
}
