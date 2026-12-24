"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import AmountInput from "@/components/AmountInput";
import { useMe } from "@/components/AuthGuard";
import Done from "@/components/Done";
import FieldError from "@/components/FieldError";
import { ApiError, postOnce } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import { formatPaise, parseRupees } from "@/lib/money";
import styles from "./page.module.css";

const QUICK_AMOUNTS = [500, 1000, 2000];

export default function AddMoneyPage() {
  const { me, reloadMe } = useMe();
  const [amount, setAmount] = useState("");
  const [pay, setPay] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [amountError, setAmountError] = useState("");
  const [added, setAdded] = useState<{ amountPaise: number; balance: number | null } | null>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const amountPaise = parseRupees(amount);
  const valid = amountPaise !== null && amountPaise >= 100 && amountPaise <= 10_000_000;

  useEffect(() => {
    reloadMe().catch(() => {});
  }, [reloadMe]);

  // a pay page the customer is short for sends the missing amount and its own token
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setAmount(params.get("amount") ?? "");
    setPay(params.get("pay") ?? "");
  }, []);

  // on touch screens this would open the keyboard over the page
  useEffect(() => {
    if (!added && matchMedia("(pointer: fine)").matches) amountInput.current?.focus();
  }, [added]);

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
      await postOnce("/wallet/add-money", { amountPaise });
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
            <Link href={pay ? `/pay/${pay}` : "/home"} className="button-link">
              {pay ? "Back to payment" : "Back to home"}
            </Link>
          </Done>
        ) : (
          <form className="stack" onSubmit={handleSubmit} onKeyDown={ignoreHeldEnter}>
            <label>
              Amount
              <AmountInput ref={amountInput} value={amount} onChange={(e) => changeAmount(e.target.value)} aria-invalid={!!amountError} />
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
              <p>
                <span>After adding</span>
                <b>{formatPaise(me.balancePaise + (valid ? amountPaise : 0))}</b>
              </p>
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
