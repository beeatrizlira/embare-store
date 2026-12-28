'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export function useFocusFirstError() {
  const formRef = useRef<HTMLFormElement>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (attempt === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempt]);

  const focusFirstError = useCallback(() => setAttempt((current) => current + 1), []);

  return { formRef, focusFirstError };
}
