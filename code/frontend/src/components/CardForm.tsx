import { useId, useState } from 'react';

import type { CardDraft } from '../api/types';
import { useFormSubmit, type FieldErrors } from '../hooks/useFormSubmit';

const SIDE_MAX = 2000;

interface CardFormProps {
  initialValue?: CardDraft; // editing; adding when missing
  onSave: (body: CardDraft) => Promise<unknown>;
  onCancel: () => void;
  cancelLabel?: string;
}

export default function CardForm({ initialValue, onSave, onCancel, cancelLabel = 'Cancel' }: CardFormProps) {
  const id = useId();
  const [front, setFront] = useState(initialValue?.front ?? '');
  const [back, setBack] = useState(initialValue?.back ?? '');
  const { fieldErrors, formError, submitting, handleSubmit } = useFormSubmit({
    validate() {
      const errors: FieldErrors = {};
      for (const [field, value] of Object.entries({ front, back })) {
        if (!value.trim()) errors[field] = `The ${field} of your card cannot be blank.`;
        else if (value.length > SIDE_MAX) errors[field] = 'Use 2,000 characters or fewer.';
      }
      return errors;
    },
    async submit() {
      await onSave({ front: front.trim(), back: back.trim() });
      // An added card clears the form for the next one
      if (!initialValue) {
        setFront('');
        setBack('');
      }
    },
  });

  const sides = [
    { field: 'front', label: 'Front', value: front, setValue: setFront, placeholder: 'Question or prompt' },
    { field: 'back', label: 'Back', value: back, setValue: setBack, placeholder: 'Answer or explanation' },
  ];

  return <form className="ws4-form flashcard-form" onSubmit={handleSubmit} noValidate>
    <fieldset disabled={submitting}>
      <div className="card-fields">
        {sides.map(({ field, label, value, setValue, placeholder }) => {
          const error = fieldErrors[field];
          return <div key={field}>
            <label htmlFor={`${id}-${field}`}>{label}</label>
            <textarea id={`${id}-${field}`} rows={3} value={value} required maxLength={SIDE_MAX}
              autoFocus={field === 'front'} onChange={(e) => setValue(e.target.value)} placeholder={placeholder}
              aria-invalid={Boolean(error)} aria-describedby={`${id}-${field}-hint`} />
            <p id={`${id}-${field}-hint`} className={error ? 'field-error' : 'field-hint'}
              role={error ? 'alert' : undefined}>{error || `${value.length.toLocaleString()} / 2,000 characters`}</p>
          </div>;
        })}
      </div>
      {formError && <p className="error-message" role="alert">{formError}</p>}
      <div className="form-actions">
        <button className="button primary" type="submit">{submitting ? 'Saving…' : initialValue ? 'Save changes' : 'Save card'}</button>
        <button className="button secondary" type="button" onClick={onCancel}>{cancelLabel}</button>
      </div>
    </fieldset>
  </form>;
}
