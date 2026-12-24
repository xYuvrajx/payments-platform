"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useMe } from "@/components/AuthGuard";
import Badge from "@/components/Badge";
import CopyButton from "@/components/CopyButton";
import Icon from "@/components/Icon";
import { api, ApiError } from "@/lib/api";
import { formatPaise } from "@/lib/money";
import type { PassbookEntry, PaymentRequest } from "@/lib/types";
import { useNow } from "@/lib/useNow";
import PassbookTable from "../passbook/PassbookTable";
import RequestList from "./RequestList";
import styles from "./page.module.css";

export default function HomePage() {
  const { me, reloadMe } = useMe();
  const [requests, setRequests] = useState<PaymentRequest[] | null>(null);
  const [requestsError, setRequestsError] = useState("");
  const [passbook, setPassbook] = useState<PassbookEntry[] | null>(null);
  const [passbookError, setPassbookError] = useState("");
  const now = useNow(30_000);
  const waiting = requests?.filter((request) => Date.parse(request.expiresAt) > now) ?? null;
  const balance = formatPaise(me.balancePaise);

  const load = useCallback(() => {
    api<PaymentRequest[]>("/payment-requests")
      .then(setRequests)
      .catch((e) => {
        if (!(e instanceof ApiError)) throw e;
        setRequestsError(e.message);
      });
    api<PassbookEntry[]>("/passbook")
      .then(setPassbook)
      .catch((e) => {
        if (!(e instanceof ApiError)) throw e;
        setPassbookError(e.message);
      });
    reloadMe().catch(() => {});
  }, [reloadMe]);

  // again on every tick of now, and when a transfer changes the balance
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) load();
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [load, now, me.balancePaise]);

  function retry() {
    setRequestsError("");
    setPassbookError("");
    load();
  }

  return (
    <div className="page">
      <div className={styles.top}>
        <section className={styles.hero} aria-labelledby="balance-title">
          <div>
            <p className={styles.greeting}>{greeting()}</p>
            <h1 className={styles.name}>{me.name}</h1>
          </div>
          <div>
            <p id="balance-title" className={styles.balanceLabel}>
              Wallet balance
            </p>
            {/* longer than Rs 99,99,999.99 */}
            <p className={balance.length > 13 ? `${styles.amount} ${styles.long}` : styles.amount}>{balance}</p>
          </div>
          <div className={styles.upi}>
            <span>{me.upiId}</span>
            <CopyButton text={me.upiId} label="Copy ID" className={styles.copy} />
          </div>
        </section>

        <nav className={styles.actions} aria-label="Quick actions">
          <Link href="/add-money" className={styles.action}>
            <Icon name="plus" size={22} />
            Add money
          </Link>
          <Link href="/send" className={styles.action}>
            <Icon name="send" size={22} />
            Send
          </Link>
          <Link href="/passbook" className={styles.action}>
            <Icon name="list" size={22} />
            Passbook
          </Link>
        </nav>

        <section className={`card ${styles.requests}`} aria-labelledby="requests-title" aria-busy={waiting === null && !requestsError}>
          <div className="card-head">
            <h2 id="requests-title" className={styles.requestsTitle}>
              Waiting for you
              {waiting && waiting.length > 0 && <Badge tone="pending">{waiting.length}</Badge>}
            </h2>
            {waiting && waiting.length > 3 && <Link href="/home/requests">See all</Link>}
          </div>
          {waiting === null && requestsError && (
            <div className="empty load-error">
              <p role="alert">{requestsError}</p>
              <button type="button" className="secondary small" onClick={retry}>
                Try again
              </button>
            </div>
          )}
          {waiting === null && !requestsError && <div className={`skeleton ${styles.requestSkeleton}`} />}
          {waiting?.length === 0 && (
            <div className={styles.nothingWaiting}>
              <p>No requests right now</p>
              <p className="hint">When a shop asks you to pay, it shows up here.</p>
            </div>
          )}
          {/* server sorts by expiry, soonest first */}
          {waiting && waiting.length > 0 && <RequestList requests={waiting.slice(0, 3)} now={now} />}
        </section>
      </div>

      <section className="card" aria-labelledby="recent-title" aria-busy={passbook === null && !passbookError}>
        <div className="card-head">
          <h2 id="recent-title">Recent activity</h2>
          {passbook && passbook.length > 0 && <Link href="/passbook">See all</Link>}
        </div>
        {passbook === null && passbookError && (
          <div className="empty load-error">
            <p role="alert">{passbookError}</p>
            <button type="button" className="secondary small" onClick={retry}>
              Try again
            </button>
          </div>
        )}
        {passbook === null && !passbookError && <div className={`skeleton ${styles.listSkeleton}`} />}
        {passbook?.length === 0 && (
          <p className="empty">
            No money in or out yet. <Link href="/add-money">Add money</Link> to get started.
          </p>
        )}
        {passbook && passbook.length > 0 && <PassbookTable entries={passbook.slice(0, 5)} />}
      </section>
    </div>
  );
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
