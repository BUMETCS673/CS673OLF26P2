import { useState, type SubmitEvent } from 'react';

import { toFailure } from '../api/client';

export type FieldErrors = Record<string, string>;

interface FormSubmitOptions {
  validate: () => FieldErrors; // empty when the form can be sent
  submit: () => Promise<unknown>; // the request plus whatever follows its success
  errorFields?: Record<string, string>; // error code -> field, e.g. { conflict: 'email' }
}

// A form's submit flow: check the fields, send, and show a failure next to its field or in the banner
export function useFormSubmit({ validate, submit, errorFields = {} }: FormSubmitOptions) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (submitting) return;
    const errors = validate();
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await submit();
    } catch (err) {
      const { code = '', field, message } = toFailure(err);
      const target = errorFields[code] ?? (code === 'validation_error' ? field : undefined);
      if (target) setFieldErrors({ [target]: message });
      else setFormError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return { fieldErrors, formError, submitting, handleSubmit };
}
