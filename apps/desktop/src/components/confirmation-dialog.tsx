import type { ReactNode } from "react";

import { Button } from "./forms";
import "./confirmation-dialog.css";

export interface ConfirmationDialogProps {
  eyebrow?: string;
  title: string;
  description: ReactNode;
  icon?: "delete" | "calendar-check";
  tone?: "danger" | "info";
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
  icon = "delete",
  tone = "danger",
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
        className={`confirmation-dialog confirmation-dialog--${tone}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirmation-dialog-title"
        aria-describedby="confirmation-dialog-description"
      >
        <div className="confirmation-dialog__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            {icon === "calendar-check" ? (
              <path d="M7 2v3m10-3v3M4 9h16M5.5 4h13a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13A1.5 1.5 0 0 1 5.5 4Zm3.5 10 2.2 2.2L16 11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            )}
          </svg>
        </div>
        <p className="confirmation-dialog__eyebrow">{eyebrow}</p>
        <h3 id="confirmation-dialog-title">{title}</h3>
        <div className="confirmation-dialog__description" id="confirmation-dialog-description">{description}</div>
        {error && <div className="confirmation-dialog__error">{error}</div>}
        <div className="confirmation-dialog__actions">
          <Button compact disabled={busy} onClick={onCancel}>{cancelLabel}</Button>
          <Button compact variant={tone === "info" ? "primary" : "danger"} disabled={busy} onClick={onConfirm}>
            {busy ? busyLabel : confirmLabel}
          </Button>
        </div>
      </section>
    </div>
  );
}
