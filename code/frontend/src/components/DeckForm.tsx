import { useId, useState } from 'react';

import type { Deck } from '../api/types';
import { useFormSubmit, type FieldErrors } from '../hooks/useFormSubmit';

const NAME_MAX = 120;
const DESCRIPTION_MAX = 1000;

interface DeckFormProps {
  initialValue?: Pick<Deck, 'name' | 'description'>; // editing; creating when missing
  onSave: (body: { name: string; description: string }) => Promise<unknown>;
  onCancel: () => void;
}

export default function DeckForm({ initialValue, onSave, onCancel }: DeckFormProps) {
  const id = useId();
  const [name, setName] = useState(initialValue?.name ?? '');
  const [description, setDescription] = useState(initialValue?.description ?? '');
  const { fieldErrors, formError, submitting, handleSubmit } = useFormSubmit({
    validate() {
      const errors: FieldErrors = {};
      if (!name.trim()) errors.name = 'Give your deck a name.';
      else if (name.trim().length > NAME_MAX) errors.name = 'Use 120 characters or fewer.';
      if (description.length > DESCRIPTION_MAX) errors.description = 'Use 1,000 characters or fewer.';
      return errors;
    },
    submit: () => onSave({ name: name.trim(), description: description.trim() }),
  });

  return <form className="ws4-form" onSubmit={handleSubmit} noValidate>
    <fieldset disabled={submitting}>
      <label htmlFor={`${id}-name`}>Deck name</label>
      <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)}
        autoFocus required maxLength={NAME_MAX} placeholder="e.g. Spanish vocabulary"
        aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? `${id}-name-error` : undefined} />
      {fieldErrors.name && <p className="field-error" id={`${id}-name-error`} role="alert">{fieldErrors.name}</p>}
      <label htmlFor={`${id}-description`}>Description <span className="optional">optional</span></label>
      <textarea id={`${id}-description`} rows={3} value={description} maxLength={DESCRIPTION_MAX}
        onChange={(e) => setDescription(e.target.value)} placeholder="What will you learn?"
        aria-invalid={Boolean(fieldErrors.description)}
        aria-describedby={fieldErrors.description ? `${id}-description-error` : undefined} />
      {fieldErrors.description
        && <p className="field-error" id={`${id}-description-error`} role="alert">{fieldErrors.description}</p>}
      {formError && <p className="error-message" role="alert">{formError}</p>}
      <div className="form-actions">
        <button className="button primary" type="submit">{submitting ? 'Saving…' : initialValue ? 'Save changes' : 'Create deck'}</button>
        <button className="button secondary" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </fieldset>
  </form>;
}
