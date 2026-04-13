'use client';

/**
 * Valida um CPF usando o algoritmo oficial da Receita Federal.
 *
 * O hook retorna uma função estável (sem re-render) para uso em schemas Zod
 * ou qualquer validação customizada.
 *
 * Algoritmo:
 * 1. Remove caracteres não numéricos e garante 11 dígitos.
 * 2. Rejeita sequências de dígitos iguais (ex: 111.111.111-11), que passariam
 *    matematicamente mas são inválidas pela Receita Federal.
 * 3. Calcula o 1º dígito verificador:
 *    - Multiplica os primeiros 9 dígitos pelos pesos 10 → 2.
 *    - Soma os produtos.
 *    - Resto = soma % 11; se < 2, dígito = 0; caso contrário, dígito = 11 - resto.
 * 4. Calcula o 2º dígito verificador:
 *    - Multiplica os primeiros 10 dígitos pelos pesos 11 → 2.
 *    - Mesma lógica de resto.
 * 5. Compara os dígitos calculados com os dois últimos dígitos do CPF.
 */
export function useCpfValidation(): (cpf: string) => boolean {
  function validate(cpf: string): boolean {
    // Etapa 1: limpa e verifica tamanho
    const digits = cpf.replace(/\D/g, '');
    if (digits.length !== 11) return false;

    // Etapa 2: rejeita sequências uniformes (00000000000, 11111111111, etc.)
    if (/^(\d)\1{10}$/.test(digits)) return false;

    // Etapa 3: calcula o 1º dígito verificador
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      // Peso começa em 10 e decresce até 2
      sum += Number(digits[i]) * (10 - i);
    }
    let remainder = sum % 11;
    const firstVerifier = remainder < 2 ? 0 : 11 - remainder;

    if (Number(digits[9]) !== firstVerifier) return false;

    // Etapa 4: calcula o 2º dígito verificador
    sum = 0;
    for (let i = 0; i < 10; i++) {
      // Peso começa em 11 e decresce até 2
      sum += Number(digits[i]) * (11 - i);
    }
    remainder = sum % 11;
    const secondVerifier = remainder < 2 ? 0 : 11 - remainder;

    // Etapa 5: confirma os dois dígitos verificadores
    return Number(digits[10]) === secondVerifier;
  }

  // A função não depende de estado — retornar direto é equivalente a useCallback
  return validate;
}
