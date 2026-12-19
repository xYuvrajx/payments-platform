"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import AmountInput from "@/components/AmountInput";
import styles from "@/components/Dialog.module.css";
import { api, ApiError } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import { formatPaise, parseRupees } from "@/lib/money";
import type { PaymentRequest } from "@/lib/types";

type Props = {
  payment: PaymentRequest;
  idempotencyKey: string;
  onClose: () => void;
  onRefunded: (message: string) => void;
};

export default function RefundDialog({ payment, idempotencyKey, onClose, onRefunded }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const refundable = payment.amountPaise - payment.refundedPaise;
  const [amount, setAmount] = useState((refundable / 100).toFixed(2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // showModal() gives focus trapping, Escape to close and the dimmed page behind for free
  useEffect(() => {
    dialog.current?.showModal();
    // On a touch screen the keypad would cover the buttons, and the full amount is already filled in
    if (matchMedia("(pointer: coarse)").matches) dialog.current?.focus();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const amountPaise = parseRupees(amount);
    if (!amountPaise || amountPaise > refundable) {
      setError(`Enter an amount up to ${formatPaise(refundable)}`);
      return;
    }

    setBusy(true);
    setError("");
    try {
      await api(`/merchant/payments/${payment.id}/refunds`, { method: "POST", body: { amountPaise }, idempotencyKey });
      // Closing it before the page removes it puts focus back on the Refund button that opened it
      dialog.current?.close();
      onRefunded(`Refunded ${formatPaise(amountPaise)} to ${payment.customerUpiId} for order ${payment.orderRef}`);
    } catch (e) {
      setBusy(false);
      if (!(e instanceof ApiError)) throw e;
      setError(e.message);
    }
  }

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      tabIndex={-1}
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
      aria-labelledby="refund-title"
      aria-describedby="refund-detail"
    >
      <form className={`stack ${styles.body}`} onSubmit={handleSubmit} onKeyDown={ignoreHeldEnter}>
        <div className={styles.head}>
          <h2 id="refund-title">Refund order {payment.orderRef}</h2>
          <p id="refund-detail" className={styles.detail}>
            {payment.customerUpiId} paid {formatPaise(payment.amountPaise)}
            {payment.refundedPaise > 0 && (
              <>
                <br />
                {formatPaise(payment.refundedPaise)} already refunded
              </>
            )}
          </p>
        </div>

        <label>
          Amount to refund
          <AmountInput value={amount} onChange={(e) => setAmount(e.target.value)} required aria-invalid={!!error} />
          <span className="hint">
            Up to {formatPaise(refundable)}, taken from your balance.
            <br />
            You don&apos;t get the 2% fee back.
          </span>
        </label>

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
            Cancel
          </button>
          <button type="submit" aria-disabled={busy}>
            {busy ? "Refunding…" : "Refund"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
