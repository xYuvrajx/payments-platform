"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMe } from "@/components/AuthGuard";
import Badge from "@/components/Badge";
import ConfirmDialog from "@/components/ConfirmDialog";
import Done from "@/components/Done";
import FieldError from "@/components/FieldError";
import Icon from "@/components/Icon";
import PinInput from "@/components/PinInput";
import { api, ApiError, DEMO_PIN, newIdempotencyKey } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import { formatPaise } from "@/lib/money";
import type { PayDetails } from "@/lib/types";
import { useNow } from "@/lib/useNow";
import styles from "./page.module.css";

const NOT_AVAILABLE = "It may have been paid already, or it was meant for a different account. Ask the shop to send you a new link.";

export default function PayPage() {
  const { token } = useParams<{ token: string }>();
  const { me, reloadMe } = useMe();
  const [payment, setPayment] = useState<PayDetails | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [pin, setPin] = useState("");
  const [idempotencyKey] = useState(newIdempotencyKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pinError, setPinError] = useState("");
  const [confirmingDecline, setConfirmingDecline] = useState(false);
  const [declineError, setDeclineError] = useState("");
  const [paid, setPaid] = useState(false);
  const [balanceLeft, setBalanceLeft] = useState<number | null>(null);
  const now = useNow(1000);
  const pinInput = useRef<HTMLInputElement>(null);

  // quiet keeps the payment on screen when there is no answer
  const load = useCallback(async (quiet = false) => {
    try {
      setPayment(await api<PayDetails>(`/pay/${token}`));
      setLoadedAt(Date.now());
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      if (e.status === 404) setLoadError(NOT_AVAILABLE);
      else if (!quiet) setLoadError(e.message);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  // money may have arrived while the customer was in another tab
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) reloadMe().catch(() => {});
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [reloadMe]);

  const expiresAt = payment ? new Date(payment.expiresAt).getTime() : 0;
  const canAfford = payment !== null && me.balancePaise >= payment.amountPaise;
  // it may have been paid since it was loaded
  const checking = payment?.status === "PENDING" && now >= expiresAt && loadedAt < expiresAt;

  useEffect(() => {
    if (!checking || busy) return;
    load(true);
    const timer = setInterval(() => load(true), 5000);
    return () => clearInterval(timer);
  }, [checking, busy, load]);

  // autoFocus would scroll the amount off a short screen
  useEffect(() => {
    if (canAfford) pinInput.current?.focus({ preventScroll: true });
  }, [canAfford]);

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setPinError("");
    try {
      await api(`/pay/${token}/approve`, { method: "POST", body: { pin }, idempotencyKey });
      const fresh = await reloadMe().catch(() => null);
      setBalanceLeft(fresh?.balancePaise ?? null);
      setPaid(true);
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      // paid, declined or expired since the page loaded
      const stale = e.status === 404 || e.status === 409;
      const wrongPin = e.fieldErrors.pin ?? (e.message.includes("PIN") ? e.message : "");
      if (stale) {
        await load();
        // only seen when the payment still looks open here
        setError(e.message);
      } else if (wrongPin) {
        setPin("");
        setPinError(wrongPin);
        pinInput.current?.focus();
      } else {
        setError(e.message);
        // it may have gone through without an answer
        if (e.status === 0 || e.status >= 500) await load(true);
      }
    } finally {
      setBusy(false);
    }
  }

  async function decline() {
    if (busy) return;
    setBusy(true);
    setDeclineError("");
    try {
      await api(`/pay/${token}/decline`, { method: "POST" });
      setConfirmingDecline(false);
      setPayment((p) => p && { ...p, status: "DECLINED" });
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      const stale = e.status === 404 || e.status === 409;
      if (stale) {
        setConfirmingDecline(false);
        load();
      } else {
        setDeclineError(e.message);
      }
    } finally {
      setBusy(false);
    }
  }

  function retry() {
    setLoadError("");
    load();
  }

  if (loadError) {
    return (
      <section className={`card ${styles.checkout}`}>
        <div className={styles.unavailable}>
          <span className={styles.unavailableIcon}>
            <Icon name="payments" size={26} />
          </span>
          <h1 className={styles.merchantName}>{loadError === NOT_AVAILABLE ? "This payment isn't available" : "Couldn't load this payment"}</h1>
          <p className={`hint ${styles.note}`} role="alert">
            {loadError}
          </p>
        </div>
        {loadError !== NOT_AVAILABLE && (
          <button type="button" onClick={retry}>
            Try again
          </button>
        )}
        <Link href="/home" className="button-link secondary">
          Back to home
        </Link>
      </section>
    );
  }

  if (!payment) {
    return (
      <section className={`card ${styles.checkout}`} aria-busy="true">
        <div className={`skeleton ${styles.skeletonWho}`} />
        <div className={`skeleton ${styles.skeletonAmount}`} />
        <div className={`skeleton ${styles.skeletonPay}`} />
      </section>
    );
  }

  const amount = formatPaise(payment.amountPaise);
  const missingPaise = payment.amountPaise - me.balancePaise;

  if (paid) {
    return (
      <section className={`card ${styles.checkout}`}>
        <h1 className="sr-only">Payment done</h1>
        <Done amount={amount} title={`Paid to ${payment.merchantName}`} detail={`Order ${payment.orderRef}${balanceLeft === null ? "" : ` · You have ${formatPaise(balanceLeft)} left`}`}>
          <Link href="/passbook" className="button-link secondary">
            See passbook
          </Link>
          <Link href="/home" className="button-link">
            Back to home
          </Link>
        </Done>
      </section>
    );
  }

  const secondsLeft = Math.ceil((expiresAt - now) / 1000);
  const open = payment.status === "PENDING" && secondsLeft > 0;
  const paying = busy && !confirmingDecline;
  const closed = checking ? { label: "Checking…", note: "Time is up. Checking if this was paid." } : closedState(payment);

  return (
    <>
      <section className={`card ${styles.checkout}`} aria-labelledby="pay-title">
        <div className={styles.merchant}>
          <span className={styles.avatar} aria-hidden="true">
            {[...payment.merchantName][0].toUpperCase()}
          </span>
          <div>
            <h1 id="pay-title" className={styles.merchantName}>
              {payment.merchantName}
            </h1>
            <p className="hint">{payment.merchantUpiId}</p>
          </div>
        </div>

        <div className={styles.summary}>
          <p className={styles.kind}>{payment.forYou ? "Payment request" : "Payment link"}</p>
          <p className={styles.amount}>{amount}</p>
          <p className={styles.order}>Order {payment.orderRef}</p>
          <p className={styles.status}>{open ? <Badge tone="pending">Expires in {countdown(secondsLeft)}</Badge> : <Badge tone="muted">{closed.label}</Badge>}</p>
        </div>

        {open ? (
          <div className={styles.actions}>
            {!canAfford ? (
              <>
                <p className={`notice warn ${styles.centred}`}>
                  You have {formatPaise(me.balancePaise)}. Add&nbsp;{formatPaise(missingPaise)} more to pay this.
                </p>
                <Link href={`/add-money?amount=${Math.max(missingPaise, 100) / 100}&pay=${token}`} className="button-link">
                  Add money
                </Link>
              </>
            ) : (
              <form className={styles.form} onSubmit={pay} onKeyDown={ignoreHeldEnter}>
                <label className={styles.pin}>
                  Enter your PIN
                  <PinInput ref={pinInput} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} required aria-invalid={!!pinError} />
                  <FieldError message={pinError} />
                  {me.demo && <span className="hint">The demo PIN is {DEMO_PIN}</span>}
                </label>
                {error && (
                  <p className={`error ${styles.centred}`} role="alert">
                    {error}
                  </p>
                )}
                <button type="submit" aria-disabled={busy}>
                  {paying ? "Paying…" : `Pay ${amount}`}
                </button>
              </form>
            )}
            {payment.forYou && (
              <button type="button" className={`ghost ${styles.decline}`} aria-disabled={busy} onClick={() => !busy && setConfirmingDecline(true)}>
                Decline request
              </button>
            )}
          </div>
        ) : (
          <>
            <p className={`hint ${styles.note}`} role="status">
              {closed.note}
            </p>
            <Link href="/home" className="button-link secondary">
              Back to home
            </Link>
          </>
        )}
      </section>

      {confirmingDecline && (
        <ConfirmDialog
          title="Decline this request?"
          cancelLabel="Keep request"
          confirmLabel={busy ? "Declining…" : "Decline"}
          busy={busy}
          error={declineError}
          onConfirm={decline}
          onClose={() => {
            setConfirmingDecline(false);
            setDeclineError("");
          }}
        >
          <span className={styles.nameInText}>{payment.merchantName}</span> will be told, and you can&apos;t pay it after that.
        </ConfirmDialog>
      )}
    </>
  );
}

function countdown(secondsLeft: number) {
  const minutes = Math.floor(secondsLeft / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours > 0) return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
  if (minutes >= 10) return `${minutes} min`;
  return `${minutes}:${String(secondsLeft % 60).padStart(2, "0")}`;
}

function closedState(payment: PayDetails) {
  if (payment.status === "APPROVED" || payment.status === "REFUNDED") return { label: "Paid", note: "You've already paid this. It's in your passbook." };
  if (payment.status === "DECLINED") return { label: "Declined", note: `You declined this request. ${payment.merchantName} has been told.` };
  return { label: "Expired", note: `Ask ${payment.merchantName} to send you a new ${payment.forYou ? "request" : "link"}.` };
}
