import { useId, useState, type SubmitEvent } from 'react';

import { toFailure, type Failure } from '../../api/client';
import type { GenerateBody } from '../../api/generate';
import type { MaterialsApi } from '../../api/materials';
import { useMaterialUpload } from '../../hooks/useMaterialUpload';
import FieldMessage from './FieldMessage';
import MaterialFields from './MaterialFields';

// The server's limits, so a mistake is caught before it spends any of the free quota
const MAX_CARDS = 25;
const TOPIC_MAX = 2000;

type Mode = GenerateBody['mode'];
type Field = 'count' | 'prompt' | 'file' | 'topic'; // the body's names, which the server's error.field uses too

const MODES: [Mode, string][] = [
  ['prompt', 'Write a prompt'],
  ['file', 'Upload a file'],
];

const MESSAGES = {
  count: `Choose between 1 and ${MAX_CARDS} cards.`,
  topicRequired: 'Describe what the cards should cover.',
  topicTooLong: 'Keep the topic to 2,000 characters or fewer.',
  fileRequired: 'Choose a PDF, TXT or MD file.',
  focusRequired: 'Say what you want to focus on.',
};

// Each field's input id. Only one of the two topic inputs is ever on the page.
const INPUT_IDS: Record<Field, string> = { count: 'count', prompt: 'topic', file: 'file', topic: 'topic' };
const FIELD_ORDER: Field[] = ['count', 'prompt', 'file', 'topic'];

interface GenerateFormProps {
  busy: boolean; // a generate request is running
  error: Failure | null; // from the last generate request
  onGenerate: (body: GenerateBody) => void;
  onSuggest: () => Promise<{ topics: string[] }>; // topics to learn next
  materialsApi: MaterialsApi;
}

/**
 * The generate form: a prompt or a file, and how many cards.
 *
 * File mode has two steps. Generate first uploads the file, and once it's ready, asks what to focus
 * on, and Generate sends that. Suggest something offers topics, and picking one fills in the prompt.
 */
export default function GenerateForm({ busy, error, onGenerate, onSuggest, materialsApi }: GenerateFormProps) {
  const id = useId();
  const [mode, setMode] = useState<Mode>('prompt');
  const [count, setCount] = useState('10');
  const [topic, setTopic] = useState('');
  const [chosenFile, setChosenFile] = useState<File | null>(null);
  const [focus, setFocus] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [suggesting, setSuggesting] = useState(false);
  const [suggestions, setSuggestions] = useState<string[] | null>(null); // null until the first answer
  const [suggestError, setSuggestError] = useState<Failure | null>(null);
  const { upload, reset, uploading, material, error: uploadError } = useMaterialUpload(materialsApi);

  const materialReady = material?.status === 'ready';
  const preparing = uploading || material?.status === 'processing';
  // In file mode, the count comes with the question about the topic
  const showCount = mode !== 'file' || materialReady;
  const topicFromServer = error?.field === 'topic' ? error.message : undefined;
  // Invalid when our own check failed, or when the server named the field
  const invalid = (field: Field) => Boolean(errors[field]) || error?.field === field;
  const clearError = (field: Field) => setErrors(({ [field]: _cleared, ...rest }) => rest);

  function forgetFile() {
    reset();
    setChosenFile(null);
    setFocus('');
    clearError('file');
    clearError('topic');
  }

  // The file input exists only in file mode and comes back empty, so the file goes with it
  function chooseMode(value: Mode) {
    setMode(value);
    forgetFile();
  }

  function chooseFile(file: File | null) {
    forgetFile();
    setChosenFile(file);
  }

  async function suggest() {
    setSuggesting(true);
    setSuggestions(null);
    setSuggestError(null);
    try {
      setSuggestions((await onSuggest()).topics);
    } catch (failure) {
      setSuggestError(toFailure(failure));
    } finally {
      setSuggesting(false);
    }
  }

  function pickSuggestion(suggestion: string) {
    chooseMode('prompt');
    setTopic(suggestion);
    clearError('prompt');
    setSuggestions(null);
  }

  // Focuses the first field with a problem, so a screen reader reads its message out
  function showErrors(found: Partial<Record<Field, string>>) {
    setErrors(found);
    const first = FIELD_ORDER.find((field) => found[field]);
    if (first) document.getElementById(`${id}-${INPUT_IDS[first]}`)?.focus();
    return Boolean(first);
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy || preparing) return;

    const found: Partial<Record<Field, string>> = {};
    const number = Number(count);
    if (!count.trim() || !Number.isInteger(number) || number < 1 || number > MAX_CARDS) {
      found.count = MESSAGES.count;
    }
    // Only the chosen mode's fields go in the body
    let body: GenerateBody;
    if (mode === 'prompt') {
      body = { mode, count: number, prompt: topic.trim() };
      if (!body.prompt) found.prompt = MESSAGES.topicRequired;
      else if (body.prompt.length > TOPIC_MAX) found.prompt = MESSAGES.topicTooLong;
    } else if (materialReady) {
      body = { mode, count: number, document_id: material.id, topic: focus.trim() };
      if (!body.topic) found.topic = MESSAGES.focusRequired;
    } else {
      // The first step uploads. A failed file stays chosen, so Generate tries it again.
      if (!chosenFile) showErrors({ file: MESSAGES.fileRequired });
      else {
        setErrors({});
        void upload(chosenFile);
      }
      return;
    }

    if (!showErrors(found)) onGenerate(body);
  }

  return <form className="generate-form" onSubmit={submit} noValidate>
    <fieldset className="generate-modes">
      <legend>Generate from</legend>
      <div className="generate-mode-options">
        {MODES.map(([value, label]) => <label key={value} className="generate-mode">
          <input type="radio" name={`${id}-mode`} value={value} checked={mode === value}
            onChange={() => chooseMode(value)} />
          <span>{label}</span>
        </label>)}
      </div>
    </fieldset>

    <div className="generate-suggest">
      <button type="button" className="button secondary" disabled={busy || suggesting}
        onClick={suggest}>Suggest something</button>
      {suggesting && <p className="field-hint">Thinking of topics…</p>}
      {suggestError && <p className="error-message" role="alert">{suggestError.message}</p>}
      {suggestions?.length === 0 && <p className="field-hint">No suggestions this time. Try again.</p>}
      {suggestions && suggestions.length > 0 && <div className="topic-chips" role="group" aria-label="Topics to learn">
        {suggestions.map((suggestion) => <button key={suggestion} type="button" className="topic-chip"
          onClick={() => pickSuggestion(suggestion)}>{suggestion}</button>)}
      </div>}
    </div>

    {showCount && <>
      <label htmlFor={`${id}-count`}>How many cards?</label>
      <input id={`${id}-count`} className="generate-count" type="number" min={1} max={MAX_CARDS}
        step={1} inputMode="numeric" value={count} aria-invalid={invalid('count')}
        aria-describedby={`${id}-count-message`}
        onChange={(event) => { setCount(event.target.value); clearError('count'); }} />
      <FieldMessage id={`${id}-count-message`} error={errors.count}>From 1 to {MAX_CARDS}.</FieldMessage>
    </>}

    {mode === 'prompt' && <>
      <label htmlFor={`${id}-topic`}>Topic</label>
      <textarea id={`${id}-topic`} rows={4} value={topic} aria-invalid={invalid('prompt')}
        aria-describedby={`${id}-topic-message`} placeholder="The bones of the human hand"
        onChange={(event) => { setTopic(event.target.value); clearError('prompt'); }} />
      <FieldMessage id={`${id}-topic-message`} error={errors.prompt}>
        {topic.length.toLocaleString()} / 2,000 characters
      </FieldMessage>
    </>}

    {mode === 'file' && <MaterialFields id={id} uploading={uploading} material={material}
      error={uploadError ?? (errors.file ? { message: errors.file } : null)}
      topic={focus} topicError={errors.topic || topicFromServer}
      onChooseFile={chooseFile}
      onTopicChange={(value) => { setFocus(value); clearError('topic'); }} />}

    {/* A topic error shows beside the topic instead */}
    {error && !topicFromServer && <p className="error-message" role="alert">{error.message}</p>}

    <div className="form-actions">
      <button type="submit" className="button primary" disabled={busy || preparing}>Generate</button>
    </div>
    {/* Always in the page, so screen readers announce the text when it appears */}
    <p className="generate-status" role="status">
      {busy ? 'Generating… this can take up to a minute.' : ''}
    </p>

    <p className="field-hint generate-privacy">
      Your prompt or file is sent to Google Gemini. Don't include personal or confidential information.
    </p>
  </form>;
}
