import { useId, useState, type SubmitEvent } from 'react';

import type { SessionState } from '../../study/session';

interface TypedAnswerProps {
  answer: SessionState['answer']; // the graded answer, or null before grading
  disabled: boolean;
  onSubmit: (typed: string) => void; // the raw text, on Enter or Check
}

// Typed mode's answer box before grading, and the typed answer with its verdict after
export default function TypedAnswer({ answer, disabled, onSubmit }: TypedAnswerProps) {
  if (!answer) return <TypedAnswerForm disabled={disabled} onSubmit={onSubmit} />;

  const correct = answer.verdict === 'correct';
  return <div className="typed-answer typed-answer-graded">
    <p className={`typed-verdict ${correct ? 'correct' : 'incorrect'}`}>{correct ? 'Correct' : 'Incorrect'}</p>
    <p className="typed-typed">
      {answer.typed.trim() ? `You typed: ${answer.typed}` : 'You typed nothing'}
    </p>
  </div>;
}

// Its own component, so every new card (even the same card again) starts with an empty box
function TypedAnswerForm({ disabled, onSubmit }: Omit<TypedAnswerProps, 'answer'>) {
  const id = useId();
  const [text, setText] = useState('');

  function submit(event: SubmitEvent) {
    event.preventDefault();
    onSubmit(text);
  }

  // Autocorrect and spellcheck are off because the learner is being tested on the spelling
  return <form className="typed-answer" onSubmit={submit}>
    <label htmlFor={id}>Your answer</label>
    <div className="typed-answer-row">
      <input id={id} className="typed-answer-input" type="text" value={text} disabled={disabled}
        onChange={(event) => setText(event.target.value)} autoFocus
        autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
      <button type="submit" className="button primary" disabled={disabled}>Check</button>
    </div>
  </form>;
}
