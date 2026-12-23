import type { ReactNode } from 'react';

interface ConfirmPanelProps {
  label: string; // the group's accessible name
  confirmLabel: string;
  busyLabel: string; // on the confirm button while the request runs
  cancelLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children: ReactNode; // the question
}

// An inline "are you sure?" for a destructive action
export default function ConfirmPanel({
  label, confirmLabel, busyLabel, cancelLabel, busy, onConfirm, onCancel, children,
}: ConfirmPanelProps) {
  return <div className="delete-confirmation" role="group" aria-label={label}>
    <p>{children}</p>
    <div className="form-actions">
      <button className="button destructive" disabled={busy} onClick={onConfirm}>{busy ? busyLabel : confirmLabel}</button>
      <button className="button secondary" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
    </div>
  </div>;
}
