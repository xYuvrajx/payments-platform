"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import AmountInput from "@/components/AmountInput";
import { useMe } from "@/components/AuthGuard";
import Done from "@/components/Done";
import FieldError from "@/components/FieldError";
import PinInput from "@/components/PinInput";
import { api, ApiError, newIdempotencyKey } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import { formatPaise, parseRupees } from "@/lib/money";
import type { PassbookEntry } from "@/lib/types";
import styles from "./page.module.css";

type Sent = { toUpiId: string; amountPaise: number };
type Person = { upiId: string; name: string };
// What the UPI ID box found: a person, why no one can be paid, or neither while it checks
type Lookup = { query: string; person?: Person; problem?: string };

export default function SendPage() {
  const { me, reloadMe } = useMe();
  const [to, setTo] = useState("");
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [recipient, setRecipient] = useState<Person | null>(null);
  const [amount, setAmount] = useState("");
  const [pin, setPin] = useState("");
  const [recent, setRecent] = useState<Person[]>([]);
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [amountError, setAmountError] = useState("");
  const [sent, setSent] = useState<(Sent & { balance: number | null }) | null>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const pinInput = useRef<HTMLInputElement>(null);

  const text = to.trim();
  const upiId = fullUpiId(text);
  // "aman", "aman@" and "aman@pay" are one wallet and share one lookup, so typing the rest of the ID keeps the match
  const query = upiId ?? text;
  // A lookup for anything else is stale and stays hidden
  const found = lookup?.query === query ? lookup : null;
  const match = found?.person;
  // The person the box found is already in the card above
  const others = recent.filter((person) => person.upiId !== match?.upiId);
  const amountPaise = parseRupees(amount);

  // Money may have come in since the balance loaded, and amounts are checked against it. Recent people are only a shortcut
  useEffect(() => {
    reloadMe().catch(() => {});
    api<PassbookEntry[]>("/passbook")
      .then((entries) => setRecent(recentPeople(entries)))
      .catch(() => {});
  }, [reloadMe]);

  // Waits for a pause in typing, so it looks up the ID you meant rather than every letter of it
  useEffect(() => {
    if (query.length < 3) return;
    let current = true;
    const timer = setTimeout(() => {
      if (!upiId) {
        setLookup({ query, problem: "A UPI ID here looks like name@pay" });
        return;
      }
      setLookup({ query });
      api<Person>(`/transfers/recipient?upiId=${encodeURIComponent(upiId)}`)
        .then((person) => current && setLookup({ query, person }))
        .catch((e: Error) => current && setLookup({ query, problem: e.message }));
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, upiId]);

  function choose(person: Person) {
    setRecipient(person);
    setError("");
    setAmountError("");
  }

  function change() {
    if (busy) return;
    setTo(recipient?.upiId ?? "");
    setRecipient(null);
    setPin("");
    setError("");
    setAmountError("");
  }

  function changeAmount(value: string) {
    setAmount(value);
    setAmountError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    // Enter in the UPI ID box picks the person it found
    if (!recipient) {
      if (match) choose(match);
      return;
    }

    setError("");
    setAmountError("");
    const problem = amountProblem(amountPaise, me.balancePaise);
    if (problem) {
      setAmountError(problem);
      amountInput.current?.focus();
      return;
    }

    setBusy(true);
    try {
      const response = await api<Sent>("/transfers", { method: "POST", body: { toUpiId: recipient.upiId, amountPaise, pin }, idempotencyKey });
      // The receipt waits for the new balance rather than show the old one; if it can't load, the receipt leaves it out
      const fresh = await reloadMe().catch(() => null);
      setSent({ ...response, balance: fresh?.balancePaise ?? null });
    } catch (e) {
      setPin("");
      pinInput.current?.focus();
      if (!(e instanceof ApiError)) throw e;
      setError(e.fieldErrors.pin ?? e.message);
    } finally {
      setBusy(false);
    }
  }

  function sendAnother() {
    setTo("");
    setLookup(null);
    setRecipient(null);
    setAmount("");
    setPin("");
    setSent(null);
    setIdempotencyKey(newIdempotencyKey());
  }

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <h1>Send money</h1>
          {!sent && <p className="hint">To a person&apos;s UPI ID. Shops send you a request instead.</p>}
        </div>
      </div>

      <section className="card">
        {sent ? (
          <Done
            amount={formatPaise(sent.amountPaise)}
            title={`Sent to ${recipient?.name ?? sent.toUpiId}`}
            detail={sent.balance === null ? sent.toUpiId : `${sent.toUpiId} · You have ${formatPaise(sent.balance)} left`}
          >
            <button type="button" className="secondary" onClick={sendAnother}>
              Send another
            </button>
            <Link href="/home" className="button-link">
              Back to home
            </Link>
          </Done>
        ) : (
          <form className="stack" onSubmit={handleSubmit} onKeyDown={ignoreHeldEnter}>
            {me.balancePaise === 0 && (
              <p className="notice warn">
                Your wallet is empty. <Link href="/add-money">Add money</Link> to start sending.
              </p>
            )}

            {recipient ? (
              <>
                <div className={styles.payee}>
                  <PersonCard person={recipient} label="Paying" />
                  <button type="button" className="secondary small" aria-disabled={busy} onClick={change}>
                    Change
                  </button>
                </div>

                <label>
                  Amount
                  <AmountInput ref={amountInput} value={amount} onChange={(e) => changeAmount(e.target.value)} required autoFocus aria-invalid={!!amountError} />
                  {amountError ? <FieldError message={amountError} /> : <span className="hint">You have {formatPaise(me.balancePaise)}</span>}
                </label>

                <label>
                  Your PIN
                  <PinInput ref={pinInput} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} required aria-invalid={!!error} />
                  <FieldError message={error} />
                </label>

                <button type="submit" aria-disabled={busy}>
                  {busy ? "Sending…" : amountPaise ? `Send ${formatPaise(amountPaise)}` : "Send money"}
                </button>
              </>
            ) : (
              <>
                <div className={styles.lookup}>
                  <label>
                    UPI ID
                    <input
                      value={to}
                      onChange={(e) => setTo(e.target.value.toLowerCase())}
                      autoFocus
                      autoCapitalize="none"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="name@pay"
                      aria-invalid={!!found?.problem}
                      aria-describedby="lookup-result"
                    />
                  </label>
                  <div id="lookup-result" aria-live="polite">
                    {match ? (
                      <button type="button" className={`${styles.person} ${styles.match}`} onClick={() => choose(match)}>
                        <PersonCard person={match} />
                        <span className={styles.pick}>Pay</span>
                      </button>
                    ) : found?.problem ? (
                      <span className="error">{found.problem}</span>
                    ) : (
                      <span className="hint">{found ? "Checking…" : "You can leave out @pay"}</span>
                    )}
                  </div>
                </div>

                {others.length > 0 && (
                  <div className={styles.recent}>
                    <p className={styles.recentTitle}>Recent</p>
                    <div className={styles.people}>
                      {others.map((person) => (
                        <button key={person.upiId} type="button" className={styles.person} onClick={() => choose(person)}>
                          <PersonCard person={person} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </form>
        )}
      </section>
    </div>
  );
}

function PersonCard({ person, label }: { person: Person; label?: string }) {
  return (
    <span className={styles.personCard}>
      <span className={styles.avatar} aria-hidden="true">
        {initials(person.name)}
      </span>
      <span className={styles.personText}>
        {label && <span className={styles.label}>{label}</span>}
        <span className={styles.name}>{person.name}</span>
        <span className="hint">{person.upiId}</span>
      </span>
    </span>
  );
}

// Checked before the server is asked, so no PIN try is spent on a transfer that can't happen
function amountProblem(amountPaise: number | null, balancePaise: number) {
  if (amountPaise === null) return "Enter an amount in rupees, like 500 or 499.50";
  if (amountPaise < 100) return "The smallest amount is ₹1";
  if (amountPaise > 10_000_000) return "You can send up to ₹1,00,000 at a time";
  if (amountPaise > balancePaise) return `That's more than your balance of ${formatPaise(balancePaise)}`;
  return null;
}

// "riya", or "riya@p" while it's typed, is short for riya@pay: every wallet here ends in @pay
function fullUpiId(text: string) {
  const [handle, domain = "pay", ...rest] = text.split("@");
  const valid = /^[a-z0-9.]{3,30}$/.test(handle) && "pay".startsWith(domain) && rest.length === 0;
  return valid ? `${handle}@pay` : null;
}

// People you sent money to or got money from, newest first
function recentPeople(entries: PassbookEntry[]): Person[] {
  const people = new Map<string, Person>();
  for (const entry of entries) {
    if (entry.type !== "TRANSFER" || !entry.counterpartyUpiId || people.has(entry.counterpartyUpiId)) continue;
    people.set(entry.counterpartyUpiId, { upiId: entry.counterpartyUpiId, name: entry.counterpartyName ?? entry.counterpartyUpiId });
  }
  return [...people.values()].slice(0, 4);
}

function initials(name: string) {
  return name
    .split(" ")
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
