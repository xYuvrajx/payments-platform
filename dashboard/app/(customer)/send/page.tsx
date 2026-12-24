"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import AmountInput from "@/components/AmountInput";
import { useMe } from "@/components/AuthGuard";
import Done from "@/components/Done";
import FieldError from "@/components/FieldError";
import PinInput from "@/components/PinInput";
import { api, ApiError, DEMO_PIN, postOnce } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import { formatPaise, parseRupees } from "@/lib/money";
import type { PassbookEntry } from "@/lib/types";
import styles from "./page.module.css";

type Sent = { toUpiId: string; amountPaise: number };
type Person = { upiId: string; name: string };
type Lookup = { query: string; person?: Person; problem?: string };

export default function SendPage() {
  const { me, reloadMe } = useMe();
  const [to, setTo] = useState("");
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [recipient, setRecipient] = useState<Person | null>(null);
  const [amount, setAmount] = useState("");
  const [pin, setPin] = useState("");
  const [recent, setRecent] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pinError, setPinError] = useState("");
  const [amountError, setAmountError] = useState("");
  const [sent, setSent] = useState<(Sent & { balance: number | null }) | null>(null);
  const upiInput = useRef<HTMLInputElement>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const pinInput = useRef<HTMLInputElement>(null);

  const text = to.trim();
  const upiId = fullUpiId(text);
  // "aman", "aman@" and "aman@pay" share one lookup
  const query = upiId ?? text;
  const found = lookup?.query === query ? lookup : null;
  const match = found?.person;
  const others = recent.filter((person) => person.upiId !== match?.upiId);
  const amountPaise = parseRupees(amount);

  useEffect(() => {
    reloadMe().catch(() => {});
    api<PassbookEntry[]>("/passbook")
      .then((entries) => setRecent(recentPeople(entries)))
      .catch(() => {});
  }, [reloadMe]);

  // on touch screens this would open the keyboard over the page
  useEffect(() => {
    if (!recipient && matchMedia("(pointer: fine)").matches) upiInput.current?.focus();
  }, [recipient]);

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
        .catch((e: Error) => current && setLookup({ query, problem: e.message.replace("merchant", "shop") }));
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, upiId]);

  function choose(person: Person) {
    setRecipient(person);
    setError("");
    setPinError("");
    setAmountError("");
  }

  function change() {
    if (busy) return;
    setTo(recipient?.upiId ?? "");
    setRecipient(null);
    setPin("");
    setError("");
    setPinError("");
    setAmountError("");
  }

  function changeAmount(value: string) {
    setAmount(value);
    setAmountError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    // Enter in the UPI ID box picks the match
    if (!recipient) {
      if (match) choose(match);
      return;
    }

    setError("");
    setPinError("");
    setAmountError("");
    setBusy(true);
    // money may have arrived since the page opened
    const short = amountPaise !== null && amountPaise > me.balancePaise;
    const { balancePaise } = short ? await reloadMe().catch(() => me) : me;
    const problem = amountProblem(amountPaise, balancePaise);
    if (problem) {
      setBusy(false);
      setAmountError(problem);
      amountInput.current?.focus();
      return;
    }

    try {
      const transfer = { toUpiId: recipient.upiId, amountPaise };
      const response = await postOnce<Sent>("/transfers", { ...transfer, pin }, transfer);
      const fresh = await reloadMe().catch(() => null);
      setSent({ ...response, balance: fresh?.balancePaise ?? null });
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      const wrongPin = e.fieldErrors.pin ?? (e.message.includes("PIN") ? e.message : "");
      if (wrongPin) {
        setPin("");
        setPinError(wrongPin);
        pinInput.current?.focus();
      } else {
        setError(e.message);
      }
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
                  <PinInput ref={pinInput} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} required aria-invalid={!!pinError} />
                  <FieldError message={pinError} />
                  {me.demo && <span className="hint">The demo PIN is {DEMO_PIN}</span>}
                </label>

                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}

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
                      ref={upiInput}
                      value={to}
                      onChange={(e) => setTo(e.target.value.toLowerCase())}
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

// checked before sending so no PIN attempt is wasted
function amountProblem(amountPaise: number | null, balancePaise: number) {
  if (amountPaise === null) return "Enter an amount in rupees, like 500 or 499.50";
  if (amountPaise < 100) return "The smallest amount is ₹1";
  if (amountPaise > 10_000_000) return "You can send up to ₹1,00,000 at a time";
  if (amountPaise > balancePaise) return `That's more than your balance of ${formatPaise(balancePaise)}`;
  return null;
}

// "riya" or half-typed "riya@p" -> riya@pay
function fullUpiId(text: string) {
  const [handle, domain = "pay", ...rest] = text.split("@");
  const valid = /^[a-z0-9.]{3,30}$/.test(handle) && "pay".startsWith(domain) && rest.length === 0;
  return valid ? `${handle}@pay` : null;
}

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
    .split(/\s+/)
    .map((word) => [...word][0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
