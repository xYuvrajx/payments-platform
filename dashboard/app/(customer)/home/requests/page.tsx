"use client";

import { useCallback, useEffect, useState } from "react";
import Badge from "@/components/Badge";
import { api, ApiError } from "@/lib/api";
import type { PaymentRequest } from "@/lib/types";
import { useNow } from "@/lib/useNow";
import RequestList from "../RequestList";
import styles from "./page.module.css";

// Back needs the full list at once to return to the same place in it
let lastRequests: PaymentRequest[] | null = null;

export default function RequestsPage() {
  const [requests, setRequests] = useState(lastRequests);
  const [error, setError] = useState("");
  const now = useNow(30_000);
  const waiting = requests?.filter((request) => Date.parse(request.expiresAt) > now) ?? null;

  const load = useCallback(async () => {
    try {
      lastRequests = await api<PaymentRequest[]>("/payment-requests");
      setRequests(lastRequests);
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function retry() {
    setError("");
    load();
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className={styles.title}>
            Waiting for you
            {waiting && waiting.length > 0 && <Badge tone="pending">{waiting.length}</Badge>}
          </h1>
          <p className="hint">Requests from shops, the soonest to expire first.</p>
        </div>
      </div>

      <section className="card" aria-label="Payment requests" aria-busy={waiting === null && !error}>
        {error && (
          <div className="empty load-error">
            <p role="alert">{error}</p>
            <button type="button" className="secondary small" onClick={retry}>
              Try again
            </button>
          </div>
        )}
        {waiting === null && !error && <div className={`skeleton ${styles.loading}`} />}
        {waiting?.length === 0 && <p className="empty">No requests right now. When a shop asks you to pay, it shows up here.</p>}
        {waiting && waiting.length > 0 && <RequestList requests={waiting} now={now} />}
      </section>
    </div>
  );
}
