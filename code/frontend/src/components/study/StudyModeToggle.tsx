import { useId } from 'react';

export type StudyMode = 'flashcard' | 'typed';

const MODES: [StudyMode, string][] = [['flashcard', 'Flashcard'], ['typed', 'Typed answer']];

interface StudyModeToggleProps {
  mode: StudyMode; // the checked one
  onChange: (mode: StudyMode) => void;
}

// The Flashcard / Typed answer switch: two radios under a hidden legend, drawn as a segmented control
export default function StudyModeToggle({ mode, onChange }: StudyModeToggleProps) {
  const id = useId();
  return <fieldset className="study-mode-toggle">
    <legend className="sr-only">Study mode</legend>
    {MODES.map(([value, label]) => <label key={value} className="study-mode">
      <input type="radio" name={`${id}-mode`} value={value} checked={mode === value}
        onChange={() => onChange(value)} />
      <span>{label}</span>
    </label>)}
  </fieldset>;
}
