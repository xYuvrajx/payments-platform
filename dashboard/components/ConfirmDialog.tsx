"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./Dialog.module.css";

type Props = {
  title: string;
  children: ReactNode;
  cancelLabel: string;
  confirmLabel: string;
  busy: boolean;
  error?: string;
  onConfirm: () => void;
  onClose: () => void;
};

// For actions that can't be undone; showModal() gives focus trapping, Escape and the dimmed page for free
export default function ConfirmDialog({ title, children, cancelLabel, confirmLabel, busy, error, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      onClose={onClose}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onKeyDown={(e) => {
        // Chrome honours a cancelled close only once per click, so a second Escape would still close it mid-request
        if (busy && e.key === "Escape") e.preventDefault();
      }}
      onClick={(e) => {
        // A click on the dialog element itself can only be on the backdrop (the padding is on .body)
        if (e.target === e.currentTarget && !busy) e.currentTarget.close();
      }}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-detail"
    >
      <div className={`stack ${styles.body}`}>
        <div className={styles.head}>
          <h2 id="confirm-title">{title}</h2>
          <p id="confirm-detail" className={styles.detail}>
            {children}
          </p>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="button-row">
          <button
            type="button"
            className="secondary"
            aria-disabled={busy}
            onClick={() => {
              if (!busy) dialog.current?.close();
            }}
          >
            {cancelLabel}
          </button>
          <button type="button" className="danger" aria-disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
