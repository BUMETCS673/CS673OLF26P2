import type { ComponentProps, ReactNode } from 'react';

type AuthFieldProps = ComponentProps<'input'> & {
  id: string; // also the input's name
  label: ReactNode;
  error?: string | null;
  hint?: ReactNode;
};

// One labelled input on the sign-in or sign-up form, with its error, or its hint when there's none
export default function AuthField({ id, label, error, hint, ...inputProps }: AuthFieldProps) {
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <input id={id} name={id} aria-invalid={Boolean(error)} {...inputProps} />
      {error ? <p className="field-error">{error}</p> : hint && <p className="field-hint">{hint}</p>}
    </>
  );
}
