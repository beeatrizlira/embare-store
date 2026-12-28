function text(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  return typeof value === 'string' ? value.trim() : '';
}

function formatZipcode(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.length === 8 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : raw;
}

export function formatAddressLines(recipient: unknown): string[] {
  if (!recipient || typeof recipient !== 'object') return [];
  const source = recipient as Record<string, unknown>;

  const street = [text(source, 'street'), text(source, 'number')].filter(Boolean).join(', ');
  const complement = text(source, 'complement');
  const cityState = [text(source, 'city'), text(source, 'state')].filter(Boolean).join('/');
  const zipcode = text(source, 'zipcode');

  return [
    text(source, 'name'),
    street && complement ? `${street} - ${complement}` : street,
    [text(source, 'neighborhood'), cityState].filter(Boolean).join(' - '),
    zipcode ? `CEP ${formatZipcode(zipcode)}` : '',
  ].filter(Boolean);
}
