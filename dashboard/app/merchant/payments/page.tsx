"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import { api, ApiError, newIdempotencyKey } from "@/lib/api";
import { isWaiting } from "@/lib/payments";
import type { PaymentRequest } from "@/lib/types";
import { useNow } from "@/lib/useNow";
import PaymentsTable from "../PaymentsTable";
import RefundDialog from "./RefundDialog";
import styles from "./page.module.css";

type Filter = "all" | "waiting" | "paid" | "refunded" | "unpaid";

const FILTERS: { value: Filter; label: string; matches: (payment: PaymentRequest) => boolean }[] = [
  { value: "all", label: "All", matches: () => true },
  { value: "waiting", label: "Waiting", matches: isWaiting },
  { value: "paid", label: "Paid", matches: (payment) => payment.status === "APPROVED" },
  { value: "refunded", label: "Refunded", matches: (payment) => payment.refundedPaise > 0 },
  { value: "unpaid", label: "Declined or expired", matches: (payment) => payment.status === "DECLINED" || payment.status === "EXPIRED" || (payment.status === "PENDING" && !isWaiting(payment)) },
];

export default function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentRequest[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [refunding, setRefunding] = useState<PaymentRequest | null>(null);
  // One key per payment until a refund of it goes through: retrying after a lost answer, even from a reopened dialog, can't refund twice
  const [refundKeys, setRefundKeys] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  // isWaiting() reads the clock, so this re-renders the page for requests that expire while it's open
  useNow(30_000);

  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    const thisLoad = ++lastLoad.current;
    try {
      const fresh = await api<PaymentRequest[]>("/merchant/payments");
      // Only the latest load counts, so a slow answer from before a later refund can't bring back old amounts
      if (thisLoad !== lastLoad.current) return;
      setPayments(fresh);
      setError("");
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      if (thisLoad === lastLoad.current) setError(e.message);
    }
  }, []);

  useEffect(() => {
    // The overview's "Waiting to be paid" figure links here with ?show=waiting
    if (new URLSearchParams(window.location.search).get("show") === "waiting") setFilter("waiting");
    load();
  }, [load]);

  // The refund message goes after 4 seconds; a newer one restarts the clock
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  function startRefund(payment: PaymentRequest) {
    setRefundKeys((keys) => (keys[payment.id] ? keys : { ...keys, [payment.id]: newIdempotencyKey() }));
    setRefunding(payment);
  }

  function refunded(payment: PaymentRequest, message: string) {
    setRefundKeys((keys) => ({ ...keys, [payment.id]: newIdempotencyKey() }));
    setRefunding(null);
    setNotice(message);
    load();
  }

  // The skeleton shows again while it loads, so the button visibly does something
  function retry() {
    setError("");
    load();
  }

  function showAll() {
    setSearch("");
    setFilter("all");
  }

  const query = search.trim().toLowerCase();
  const matchesFilter = FILTERS.find((option) => option.value === filter)!.matches;
  const matchesSearch = (payment: PaymentRequest) => !query || payment.orderRef.toLowerCase().includes(query) || payment.customerUpiId?.includes(query);
  const shown = (payments ?? []).filter((payment) => matchesFilter(payment) && matchesSearch(payment));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Payments</h1>
          <p className="hint">Requests you made here or from your server</p>
        </div>
        <Link href="/merchant/request" className="button-link">
          <Icon name="receive" size={18} />
          Request a payment
        </Link>
      </div>

      {error && payments && (
        <p className="notice failure" role="alert">
          {error}
        </p>
      )}

      <section className="card">
        {payments && payments.length > 0 && (
          <div className={styles.tools}>
            <div className="chips" role="group" aria-label="Show">
              {FILTERS.map((option) => (
                <button key={option.value} type="button" aria-pressed={filter === option.value} onClick={() => setFilter(option.value)}>
                  {option.label}
                  <span className={styles.count}>{payments.filter(option.matches).length}</span>
                </button>
              ))}
            </div>
            <label className={styles.search}>
              <span className="sr-only">Search payments</span>
              <Icon name="search" size={18} />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search order or UPI ID" />
            </label>
          </div>
        )}

        {payments === null && !error && <div className={`skeleton ${styles.loading}`} />}
        {payments === null && error && (
          <div className="empty load-error">
            <p role="alert">{error}</p>
            <button type="button" className="secondary small" onClick={retry}>
              Try again
            </button>
          </div>
        )}
        {payments?.length === 0 && (
          <p className="empty">
            No payments yet. <Link href="/merchant/request">Request one</Link>, or <Link href="/merchant/api-keys">create an API key</Link> and let your server do it.
          </p>
        )}
        {payments && payments.length > 0 && shown.length === 0 && (
          <p className={`empty ${styles.noMatch}`}>
            No payments match.{" "}
            <button type="button" className={`link ${styles.showAll}`} onClick={showAll}>
              Show all payments
            </button>
          </p>
        )}
        {shown.length > 0 && <PaymentsTable payments={shown} onRefund={startRefund} />}
      </section>

      {notice && (
        <p className={`notice info ${styles.toast}`} role="status">
          {notice}
        </p>
      )}

      {refunding && (
        <RefundDialog
          payment={refunding}
          idempotencyKey={refundKeys[refunding.id]}
          onClose={() => setRefunding(null)}
          onRefunded={(message) => refunded(refunding, message)}
        />
      )}
    </div>
  );
}
