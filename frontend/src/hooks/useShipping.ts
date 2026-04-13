'use client';

import { useState, useCallback } from 'react';
import {
  calculateShipping,
  type ShippingOption,
} from '../services/Strapi/Shipping';

interface UseShippingResult {
  options: ShippingOption[];
  selected: ShippingOption | null;
  loading: boolean;
  error: string | null;
  calculate: (
    zipcode: string,
    orderItems: { productId: number; quantity: number }[],
  ) => Promise<void>;
  select: (option: ShippingOption) => void;
}

export function useShipping(): UseShippingResult {
  const [options, setOptions] = useState<ShippingOption[]>([]);
  const [selected, setSelected] = useState<ShippingOption | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculate = useCallback(
    async (
      zipcode: string,
      orderItems: { productId: number; quantity: number }[],
    ) => {
      // Ao recalcular, descarta opção previamente selecionada
      setSelected(null);
      setOptions([]);
      setError(null);
      setLoading(true);

      try {
        const result = await calculateShipping({ zipcode, orderItems });
        setOptions(result);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Não foi possível calcular o frete.';
        setError(message);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const select = useCallback((option: ShippingOption) => {
    setSelected(option);
  }, []);

  return { options, selected, loading, error, calculate, select };
}
