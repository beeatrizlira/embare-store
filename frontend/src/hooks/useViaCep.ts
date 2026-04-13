'use client';

import { useState, useEffect, useRef } from 'react';

interface ViaCepAddress {
  street: string;      // logradouro
  neighborhood: string; // bairro
  city: string;        // localidade
  state: string;       // uf
}

interface UseViaCepResult {
  address: ViaCepAddress | null;
  loading: boolean;
  error: string | null;
}

// ViaCEP retorna { erro: true } quando o CEP não existe
interface ViaCepResponse {
  erro?: boolean;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
}

export function useViaCep(zipcode: string): UseViaCepResult {
  const [address, setAddress] = useState<ViaCepAddress | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ref para cancelar o timer de debounce ao trocar de CEP
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Ref para cancelar fetch em voo se o componente desmontar
  const abortController = useRef<AbortController | null>(null);

  useEffect(() => {
    const cleanZip = zipcode.replace(/\D/g, '');

    // Ainda não temos 8 dígitos — limpa resultados anteriores sem buscar
    if (cleanZip.length !== 8) {
      setAddress(null);
      setError(null);
      return;
    }

    // Cancela timer anterior (debounce de 300ms)
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(async () => {
      // Cancela fetch anterior ainda em andamento
      if (abortController.current) {
        abortController.current.abort();
      }
      abortController.current = new AbortController();

      setLoading(true);
      setError(null);
      setAddress(null);

      try {
        const response = await fetch(
          `https://viacep.com.br/ws/${cleanZip}/json/`,
          { signal: abortController.current.signal },
        );

        if (!response.ok) {
          throw new Error('Falha ao consultar o CEP. Tente novamente.');
        }

        const data: ViaCepResponse = await response.json();

        // ViaCEP sinaliza CEP inexistente com { erro: true }
        if (data.erro) {
          setError('CEP não encontrado. Verifique e tente novamente.');
          return;
        }

        setAddress({
          street: data.logradouro ?? '',
          neighborhood: data.bairro ?? '',
          city: data.localidade ?? '',
          state: data.uf ?? '',
        });
      } catch (err: unknown) {
        // AbortError ocorre quando cancelamos — não é um erro real
        if (err instanceof Error && err.name === 'AbortError') return;
        const message =
          err instanceof Error ? err.message : 'Erro ao buscar o CEP.';
        setError(message);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      if (abortController.current) abortController.current.abort();
    };
  }, [zipcode]);

  return { address, loading, error };
}
