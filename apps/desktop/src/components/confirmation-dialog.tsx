import type { ReactNode } from "react";

import { Button } from "./forms";
import "./confirmation-dialog.css";

export interface ConfirmationDialogProps {
  eyebrow?: string;
  title: string;
  description: ReactNode;
  error?: ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  busy?: boolean;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Canonical compact confirmation dialog for consequential actions. */
export function ConfirmationDialog({
  eyebrow = "تأیید عملیات",
  title,
  description,
  error,
  confirmLabel,
  busyLabel = "در حال انجام…",
  busy = false,
  cancelLabel = "انصراف",
  onConfirm,
  onCancel,
}: ConfirmationDialogProps) {
  return (
    <div
      className="confirmation-dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <section
        className="confirmation-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirmation-dialog-title"
        aria-describedby="confirmation-dialog-description"
      >
        <div className="confirmation-dialog__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <p className="confirmation-dialog__eyebrow">{eyebrow}</p>
        <h3 id="confirmation-dialog-title">{title}</h3>
        <div className="confirmation-dialog__description" id="confirmation-dialog-description">{description}</div>
        {error && <div className="confirmation-dialog__error">{error}</div>}
        <div className="confirmation-dialog__actions">
          <Button compact disabled={busy} onClick={onCancel}>{cancelLabel}</Button>
          <Button compact variant="danger" disabled={busy} onClick={onConfirm}>
            {busy ? busyLabel : confirmLabel}
          </Button>
        </div>
      </section>
    </div>
  );
}
