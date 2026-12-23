import { useState } from 'react';

import type { Card, CardDraft } from '../api/types';
import { useRequest } from '../hooks/useRequest';
import { describeSchedule } from '../study/describeSchedule';
import AiBadge from './AiBadge';
import CardForm from './CardForm';
import ConfirmPanel from './ConfirmPanel';

interface CardRowProps {
  card: Card;
  index: number;
  now: number; // milliseconds, read once per load so every row's badge agrees
  onSave: (id: number, body: CardDraft) => Promise<unknown>;
  onDelete: (id: number) => Promise<unknown>;
  onReport: (id: number) => Promise<unknown>;
}

export default function CardRow({ card, index, now, onSave, onDelete, onReport }: CardRowProps) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState<'delete' | 'report' | null>(null);
  const [reported, setReported] = useState(false);
  const { busy, error, setError, run } = useRequest();
  const number = index + 1;

  const cancel = () => {
    setConfirming(null);
    setError(null);
  };
  const report = () => run(async () => {
    await onReport(card.id);
    setReported(true);
    setConfirming(null);
  });

  return <li className="card-row">
    <div className="card-row-heading"><div className="card-row-meta"><span className="eyebrow">Card {String(number).padStart(2, '0')}</span>
      <span className="badge badge-blue">{describeSchedule(card, now)}</span>
      {card.origin === 'ai' && <AiBadge />}</div>
      {!editing && !confirming && <div className="row-actions">
        {card.origin === 'ai' && !reported && <button className="text-button" onClick={() => setConfirming('report')} aria-label={`Report card ${number}`}>Report</button>}
        <button className="text-button" onClick={() => setEditing(true)} aria-label={`Edit card ${number}`}>Edit</button>
        <button className="text-button danger" onClick={() => setConfirming('delete')} aria-label={`Delete card ${number}`}>Delete</button>
      </div>}
    </div>
    {editing ? <CardForm initialValue={card} onCancel={() => setEditing(false)} onSave={async (body) => {
      await onSave(card.id, body);
      setEditing(false);
    }} /> : <div className="card-content">
      <div><span className="field-caption">Front</span><p>{card.front}</p></div>
      <div><span className="field-caption">Back</span><p>{card.back}</p></div>
    </div>}
    {confirming === 'delete' && <ConfirmPanel label={`Confirm deleting card ${number}`} confirmLabel="Delete card"
      busyLabel="Deleting…" cancelLabel="Keep card" busy={busy} onConfirm={() => run(() => onDelete(card.id))}
      onCancel={cancel}>Delete this card? This cannot be undone.</ConfirmPanel>}
    {confirming === 'report' && <ConfirmPanel label={`Confirm reporting card ${number}`} confirmLabel="Report card"
      busyLabel="Reporting…" cancelLabel="Cancel" busy={busy} onConfirm={report} onCancel={cancel}>
      Report this card as wrong? What it came from will stop being used for other learners.
    </ConfirmPanel>}
    {reported && <p role="status">Reported, thanks. The card is still in your deck, so edit or delete it if it's wrong.</p>}
    {error && <p role="alert" className="error-message">{error.message}</p>}
  </li>;
}
