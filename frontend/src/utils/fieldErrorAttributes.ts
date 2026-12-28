export function errorMessageId(fieldId: string) {
  return `${fieldId}-error`;
}

export function fieldErrorAttributes(fieldId: string, message?: string | null) {
  return message ? { 'aria-invalid': true, 'aria-describedby': errorMessageId(fieldId) } : {};
}
