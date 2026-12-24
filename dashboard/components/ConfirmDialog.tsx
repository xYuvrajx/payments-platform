"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ignoreHeldEnter } from "@/lib/keyboard";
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

export default function ConfirmDialog({ title, children, cancelLabel, confirmLabel, busy, error, onConfirm, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const openedAt = useRef(0);
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    dialog.current?.showModal();
    openedAt.current = performance.now();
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
        // Chrome closes on a second Escape even with onCancel
        if (busy && e.key === "Escape") e.preventDefault();
      }}
      onMouseDown={(e) => {
        // the second click of a double click on the opening button lands on the backdrop
        pressedBackdrop.current = e.target === e.currentTarget && performance.now() - openedAt.current > 400;
      }}
      onClick={(e) => {
        // a drag that starts inside and ends outside also clicks the dialog
        if (e.target === e.currentTarget && pressedBackdrop.current && !busy) e.currentTarget.close();
      }}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-detail"
    >
      <div className={`stack ${styles.body}`} onKeyDown={ignoreHeldEnter}>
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
