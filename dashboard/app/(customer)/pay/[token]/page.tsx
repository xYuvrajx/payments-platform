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
import { api, ApiError, newIdempotencyKey } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import { formatPaise } from "@/lib/money";
import type { PayPage } from "@/lib/types";
import { useNow } from "@/lib/useNow";
import styles from "./page.module.css";

const NOT_AVAILABLE = "It may have been paid already, or it was meant for a different account. Ask the shop to send you a new link.";

export default function PayPage() {
  const { token } = useParams<{ token: string }>();
  const { me, reloadMe } = useMe();
  const [payment, setPayment] = useState<PayPage | null>(null);
  const [loadError, setLoadError] = useState("");
  const [pin, setPin] = useState("");
  const [idempotencyKey] = useState(newIdempotencyKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmingDecline, setConfirmingDecline] = useState(false);
  const [declineError, setDeclineError] = useState("");
  const [paid, setPaid] = useState(false);
  const [balanceLeft, setBalanceLeft] = useState<number | null>(null);
  // Ticks the countdown, and takes the Pay button away the moment time is up
  const now = useNow(1000);
  const pinInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setPayment(await api<PayPage>(`/pay/${token}`));
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      setLoadError(e.status === 404 ? NOT_AVAILABLE : e.message);
    }
  }, [token]);

  // Money may have come in since the balance loaded, and the amount is checked against it
  useEffect(() => {
    load();
    reloadMe().catch(() => {});
  }, [load, reloadMe]);

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`/pay/${token}/approve`, { method: "POST", body: { pin }, idempotencyKey });
      // The done screen waits for the new balance rather than show the old one; if it can't load, the screen leaves it out
      const fresh = await reloadMe().catch(() => null);
      setBalanceLeft(fresh?.balancePaise ?? null);
      setPaid(true);
    } catch (e) {
      setPin("");
      pinInput.current?.focus();
      if (!(e instanceof ApiError)) throw e;
      // Paid, declined or expired since the page loaded, maybe in another tab: show it as it is now
      const stale = e.status === 404 || e.status === 409;
      if (stale) load();
      else setError(e.fieldErrors.pin ?? e.message);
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

  if (loadError) {
    return (
      <section className={`card ${styles.checkout}`}>
        <div className={styles.unavailable}>
          <span className={styles.unavailableIcon}>
            <Icon name="payments" size={26} />
          </span>
          <h1 className={styles.merchantName}>{loadError === NOT_AVAILABLE ? "This payment isn't available" : "Couldn't load this payment"}</h1>
          <p className={`hint ${styles.note}`}>{loadError}</p>
        </div>
        <Link href="/home" className="button-link secondary">
          Back to home
        </Link>
      </section>
    );
  }

  // A card frame shaped like the real one, so the page doesn't jump when it arrives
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

  const secondsLeft = Math.floor((new Date(payment.expiresAt).getTime() - now) / 1000);
  const open = payment.status === "PENDING" && secondsLeft > 0;
  const shortOfMoney = me.balancePaise < payment.amountPaise;
  const paying = busy && !confirmingDecline;
  const closed = closedState(payment);

  return (
    <>
      <section className={`card ${styles.checkout}`} aria-labelledby="pay-title">
        <div className={styles.merchant}>
          <span className={styles.avatar} aria-hidden="true">
            {payment.merchantName.slice(0, 1).toUpperCase()}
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
            {shortOfMoney ? (
              <>
                <p className={`notice warn ${styles.centred}`}>
                  You have {formatPaise(me.balancePaise)}. Add&nbsp;{formatPaise(payment.amountPaise - me.balancePaise)} more to pay this.
                </p>
                <Link href="/add-money" className="button-link">
                  Add money
                </Link>
              </>
            ) : (
              <form className={styles.form} onSubmit={pay} onKeyDown={ignoreHeldEnter}>
                <label className={styles.pin}>
                  Enter your PIN
                  <PinInput ref={pinInput} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} required autoFocus aria-invalid={!!error} />
                  <FieldError message={error} />
                </label>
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
          confirmLabel={busy ? "Declining…" : "Decline request"}
          busy={busy}
          error={declineError}
          onConfirm={decline}
          onClose={() => {
            setConfirmingDecline(false);
            setDeclineError("");
          }}
        >
          {payment.merchantName} will be told, and you can&apos;t pay it after that.
        </ConfirmDialog>
      )}
    </>
  );
}

// "23 h 52 min" ("22 h" on the hour), "52 min", then minutes and seconds in the last ten minutes
function countdown(secondsLeft: number) {
  const minutes = Math.floor(secondsLeft / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours > 0) return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
  if (minutes >= 10) return `${minutes} min`;
  return `${minutes}:${String(secondsLeft % 60).padStart(2, "0")}`;
}

function closedState(payment: PayPage) {
  if (payment.status === "APPROVED" || payment.status === "REFUNDED") return { label: "Paid", note: "You've already paid this. It's in your passbook." };
  if (payment.status === "DECLINED") return { label: "Declined", note: `You declined this request. ${payment.merchantName} has been told.` };
  return { label: "Expired", note: `Ask ${payment.merchantName} to send you a new ${payment.forYou ? "request" : "link"}.` };
}
