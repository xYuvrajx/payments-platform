"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import AmountInput from "@/components/AmountInput";
import CopyButton from "@/components/CopyButton";
import Done from "@/components/Done";
import FieldError from "@/components/FieldError";
import { ApiError, postOnce } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import { formatDateTime, formatPaise, parseRupees, platformFee } from "@/lib/money";
import { payLink } from "@/lib/payments";
import type { PaymentRequest } from "@/lib/types";
import styles from "./page.module.css";

type Target = "customer" | "link";

const EXPIRY_OPTIONS = [
  { minutes: 15, label: "15 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 24 * 60, label: "24 hours" },
];

export default function RequestPaymentPage() {
  const [target, setTarget] = useState<Target>("customer");
  const [customer, setCustomer] = useState("");
  const [amount, setAmount] = useState("");
  const [orderRef, setOrderRef] = useState("");
  const [expiresInMinutes, setExpiresInMinutes] = useState(60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [created, setCreated] = useState<PaymentRequest | null>(null);
  const card = useRef<HTMLElement>(null);
  const customerInput = useRef<HTMLInputElement>(null);
  const amountInput = useRef<HTMLInputElement>(null);

  const amountPaise = parseRupees(amount);
  const valid = amountPaise !== null && amountProblem(amountPaise) === null;

  function clearFieldError(field: string) {
    setFieldErrors((errors) => ({ ...errors, [field]: "" }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    setError("");
    setFieldErrors({});
    const problem = amountProblem(amountPaise);
    if (problem) {
      setFieldErrors({ amountPaise: problem });
      amountInput.current?.focus();
      return;
    }
    const customerUpiId = target === "link" ? null : customer.includes("@") ? customer.trim() : `${customer.trim()}@pay`;

    setBusy(true);
    try {
      const body = { customerUpiId, amountPaise, orderRef, expiresInMinutes };
      setCreated(await postOnce<PaymentRequest>("/merchant/payment-links", body));
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      // 404 means the customer's UPI ID wasn't found, a 400 without fields that it belongs to a shop
      const wrongCustomer = e.status === 404 || (e.status === 400 && Object.keys(e.fieldErrors).length === 0);
      const errors: Record<string, string> = wrongCustomer ? { customerUpiId: e.message } : e.fieldErrors;
      setFieldErrors(errors);
      if (errors.customerUpiId) customerInput.current?.focus();
      setError(Object.keys(errors).length > 0 ? "" : e.message);
    } finally {
      setBusy(false);
    }
  }

  function requestAnother() {
    setCustomer("");
    setAmount("");
    setOrderRef("");
    setCreated(null);
    card.current?.focus();
  }

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>Request a payment</h1>
          <p className="hint">The customer approves it with their PIN.</p>
        </div>
      </div>

      <section ref={card} className="card" tabIndex={-1}>
        {created ? (
          <Created payment={created} onAnother={requestAnother} />
        ) : (
          <form className="stack" onSubmit={handleSubmit} onKeyDown={ignoreHeldEnter}>
            <fieldset className={styles.target}>
              <legend className={styles.legend}>Who pays?</legend>
              <label>
                <input type="radio" name="target" checked={target === "customer"} onChange={() => setTarget("customer")} />
                <span>
                  <b>A customer</b>
                  <span className="hint">On their home screen</span>
                </span>
              </label>
              <label>
                <input type="radio" name="target" checked={target === "link"} onChange={() => setTarget("link")} />
                <span>
                  <b>Anyone with a link</b>
                  <span className="hint">Can be paid only once</span>
                </span>
              </label>
            </fieldset>

            {target === "customer" && (
              <label>
                Customer&apos;s UPI ID
                <input
                  ref={customerInput}
                  value={customer}
                  onChange={(e) => {
                    setCustomer(e.target.value.toLowerCase());
                    clearFieldError("customerUpiId");
                  }}
                  required
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="name@pay"
                  aria-invalid={!!fieldErrors.customerUpiId}
                />
                <FieldError message={fieldErrors.customerUpiId} />
              </label>
            )}

            <label>
              Amount
              <AmountInput
                ref={amountInput}
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  clearFieldError("amountPaise");
                }}
                required
                aria-invalid={!!fieldErrors.amountPaise}
              />
              <FieldError message={fieldErrors.amountPaise} />
              {!fieldErrors.amountPaise && <span className="hint">{valid ? `You get ${formatPaise(amountPaise - platformFee(amountPaise))} after the 2% fee` : "We keep a 2% fee"}</span>}
            </label>

            <div className={styles.pair}>
              <label>
                Order reference
                <input
                  value={orderRef}
                  onChange={(e) => {
                    setOrderRef(e.target.value);
                    clearFieldError("orderRef");
                  }}
                  required
                  maxLength={100}
                  placeholder="e.g. #1042"
                  aria-invalid={!!fieldErrors.orderRef}
                />
                <FieldError message={fieldErrors.orderRef} />
              </label>

              <label>
                Expires after
                <select value={expiresInMinutes} onChange={(e) => setExpiresInMinutes(Number(e.target.value))}>
                  {EXPIRY_OPTIONS.map((option) => (
                    <option key={option.minutes} value={option.minutes}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" aria-disabled={busy}>
              {target === "link" ? (busy ? "Creating…" : "Create link") : busy ? "Sending…" : "Send request"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}

function Created({ payment, onAnother }: { payment: PaymentRequest; onAnother: () => void }) {
  const link = payLink(payment.token);
  const canShare = typeof navigator.share === "function";

  return (
    <Done
      amount={formatPaise(payment.amountPaise)}
      title={payment.customerUpiId ? `Request sent to ${payment.customerUpiId}` : "Payment link ready"}
      detail={`Order ${payment.orderRef} · Expires ${formatDateTime(payment.expiresAt)}`}
    >
      <div className={styles.share}>
        <p className="hint">{payment.customerUpiId ? "It's on their home screen. You can also send them this link:" : "Send this link to whoever should pay:"}</p>
        <div className={styles.linkRow}>
          <span className={styles.link}>{link}</span>
          <CopyButton text={link} label="Copy link" className={payment.customerUpiId ? "secondary" : ""} />
          {canShare && (
            <button type="button" className="secondary" onClick={() => navigator.share({ title: `Pay ${formatPaise(payment.amountPaise)}`, url: link }).catch(() => {})}>
              Share
            </button>
          )}
        </div>
      </div>
      <Link href="/merchant/payments" className={`button-link secondary ${styles.next}`}>
        See payments
      </Link>
      <button type="button" className={`secondary ${styles.next}`} onClick={onAnother}>
        New request
      </button>
    </Done>
  );
}

// same limits as the server
function amountProblem(amountPaise: number | null) {
  if (amountPaise === null) return "Enter an amount in rupees, like 500 or 499.50";
  if (amountPaise < 100) return "The smallest amount is ₹1";
  if (amountPaise > 10_000_000) return "You can request up to ₹1,00,000 at a time";
  return null;
}
