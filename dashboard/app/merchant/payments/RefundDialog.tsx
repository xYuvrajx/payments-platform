"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import AmountInput from "@/components/AmountInput";
import { useMe } from "@/components/AuthGuard";
import styles from "@/components/Dialog.module.css";
import FieldError from "@/components/FieldError";
import { ApiError, postOnce } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import { formatPaise, parseRupees } from "@/lib/money";
import type { PaymentRequest } from "@/lib/types";

type Props = {
  payment: PaymentRequest;
  onClose: () => void;
  onRefunded: (message: string, inFull: boolean) => void;
  onUnsure: () => void;
};

export default function RefundDialog({ payment, onClose, onRefunded, onUnsure }: Props) {
  const { me } = useMe();
  const dialog = useRef<HTMLDialogElement>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const openedAt = useRef(0);
  const pressedBackdrop = useRef(false);
  const refundable = payment.amountPaise - payment.refundedPaise;
  const most = Math.min(refundable, me.balancePaise);
  const [amount, setAmount] = useState((most / 100).toFixed(2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [amountError, setAmountError] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
    openedAt.current = performance.now();
    // on touch screens, keep the keyboard from covering the buttons
    if (matchMedia("(pointer: coarse)").matches) dialog.current?.focus();
    else amountInput.current?.select();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const amountPaise = parseRupees(amount);
    if (!amountPaise || amountPaise > most) {
      if (refundable === 0) setAmountError("This payment is already fully refunded");
      else setAmountError(most > 0 ? `Enter an amount up to ${formatPaise(most)}` : "Your balance is empty");
      return;
    }

    setBusy(true);
    setError("");
    try {
      // once the list shows a refund, the same amount again is a new one
      await postOnce(`/merchant/payments/${payment.id}/refunds`, { amountPaise }, { amountPaise, refundedPaise: payment.refundedPaise });
      // close first so focus returns to the Refund button
      dialog.current?.close();
      onRefunded(`Refunded ${formatPaise(amountPaise)} to ${payment.customerUpiId} for order ${payment.orderRef}`, amountPaise === refundable);
    } catch (e) {
      setBusy(false);
      if (!(e instanceof ApiError)) throw e;
      const unsure = e.status === 0 || e.status >= 500;
      setError(unsure ? "We couldn't confirm this refund. Check what is already refunded before you try again." : e.message);
      if (unsure) onUnsure();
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
        // Chrome still closes on a second Escape, even when busy
        if (busy && e.key === "Escape") e.preventDefault();
      }}
      onMouseDown={(e) => {
        // the second click of a double click on the Refund button lands on the backdrop
        pressedBackdrop.current = e.target === e.currentTarget && performance.now() - openedAt.current > 400;
      }}
      onClick={(e) => {
        // a drag that starts inside and ends outside also clicks the dialog
        if (e.target === e.currentTarget && pressedBackdrop.current && !busy) e.currentTarget.close();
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
          <AmountInput
            ref={amountInput}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setAmountError("");
            }}
            required
            readOnly={busy}
            aria-invalid={!!amountError}
          />
          <FieldError message={amountError} />
          <span className="hint">
            {most < refundable ? `Up to ${formatPaise(most)}, which is all of your balance.` : `Up to ${formatPaise(most)}, taken from your balance.`}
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
