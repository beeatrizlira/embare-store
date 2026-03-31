function normalizePiece(value?: string): string {
  if (typeof value !== 'string') return '';
  return value.trim();
}

export function formatRingSizeLabel(size?: string): string {
  const normalized = normalizePiece(size);
  if (!normalized) return '';

  const withDashMatch = normalized.match(/^t\s*-\s*(.+)$/i);
  if (withDashMatch?.[1]) {
    return `Tamanho ${withDashMatch[1].trim()}`;
  }

  const compactMatch = normalized.match(/^t(\d+)$/i);
  if (compactMatch?.[1]) {
    return `Tamanho ${compactMatch[1]}`;
  }

  return normalized;
}

export function formatVariantLabel(
  selectedColor?: string,
  selectedSize?: string,
): string {
  const color = normalizePiece(selectedColor);
  const size = formatRingSizeLabel(selectedSize);

  return [color, size].filter(Boolean).join(' / ');
}
