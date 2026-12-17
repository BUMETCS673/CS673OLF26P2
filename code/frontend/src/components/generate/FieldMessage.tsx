import type { ReactNode } from 'react';

interface FieldMessageProps {
  id: string;
  error?: string | null;
  children: ReactNode; // the hint
}

// The hint under a field, or its error in place of the hint
export default function FieldMessage({ id, error, children }: FieldMessageProps) {
  return <p id={id} className={error ? 'field-error' : 'field-hint'}>{error || children}</p>;
}
