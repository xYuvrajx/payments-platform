"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import AmountInput from "@/components/AmountInput";
import { useMe } from "@/components/AuthGuard";
import Done from "@/components/Done";
import FieldError from "@/components/FieldError";
import { api, ApiError, newIdempotencyKey } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import { formatPaise, parseRupees } from "@/lib/money";
import styles from "./page.module.css";

const QUICK_AMOUNTS = [500, 1000, 2000];

export default function AddMoneyPage() {
  const { me, reloadMe } = useMe();
  const [amount, setAmount] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [amountError, setAmountError] = useState("");
  const [added, setAdded] = useState<{ amountPaise: number; balance: number | null } | null>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const amountPaise = parseRupees(amount);
  const valid = amountPaise !== null && amountPaise >= 100 && amountPaise <= 10_000_000;

  // Money may have come in since the balance loaded, and "Balance now" should be what's there now
  useEffect(() => {
    reloadMe().catch(() => {});
  }, [reloadMe]);

  function changeAmount(text: string) {
    setAmount(text);
    setAmountError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    setError("");
    setAmountError("");
    if (!valid) {
      setAmountError("Enter ₹1 to ₹1,00,000, like 500 or 499.50");
      amountInput.current?.focus();
      return;
    }

    setBusy(true);
    try {
      await api("/wallet/add-money", { method: "POST", body: { amountPaise }, idempotencyKey });
      // The done screen waits for the new balance rather than show the old one; if it can't load, the screen leaves it out
      const fresh = await reloadMe().catch(() => null);
      setAdded({ amountPaise, balance: fresh?.balancePaise ?? null });
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      if (e.fieldErrors.amountPaise) {
        setAmountError(`Amount ${e.fieldErrors.amountPaise}`);
        amountInput.current?.focus();
      } else {
        setError(e.message);
      }
    } finally {
      setBusy(false);
    }
  }

  function addMore() {
    setAmount("");
    setAdded(null);
    setIdempotencyKey(newIdempotencyKey());
  }

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>Add money</h1>
          {!added && <p className="hint">Demo money for trying the app: no bank account is charged.</p>}
        </div>
      </div>

      <section className="card">
        {added ? (
          <Done amount={formatPaise(added.amountPaise)} title="Added to your wallet" detail={added.balance === null ? undefined : `Your balance is now ${formatPaise(added.balance)}`}>
            <button type="button" className="secondary" onClick={addMore}>
              Add more
            </button>
            <Link href="/home" className="button-link">
              Back to home
            </Link>
          </Done>
        ) : (
          <form className="stack" onSubmit={handleSubmit} onKeyDown={ignoreHeldEnter}>
            <label>
              Amount
              <AmountInput ref={amountInput} value={amount} onChange={(e) => changeAmount(e.target.value)} autoFocus aria-invalid={!!amountError} />
              {amountError ? <FieldError message={amountError} /> : <span className="hint">₹1 to ₹1,00,000 at a time</span>}
            </label>

            <div className={styles.chips}>
              {QUICK_AMOUNTS.map((rupees) => (
                <button key={rupees} type="button" className="secondary" aria-pressed={amount === String(rupees)} onClick={() => changeAmount(String(rupees))}>
                  ₹{rupees.toLocaleString("en-IN")}
                </button>
              ))}
            </div>

            <div className={styles.preview}>
              <p>
                <span>Balance now</span>
                <span>{formatPaise(me.balancePaise)}</span>
              </p>
              {valid && (
                <p>
                  <span>After adding</span>
                  <b>{formatPaise(me.balancePaise + amountPaise)}</b>
                </p>
              )}
            </div>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" aria-disabled={busy}>
              {busy ? "Adding…" : valid ? `Add ${formatPaise(amountPaise)}` : "Add money"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
