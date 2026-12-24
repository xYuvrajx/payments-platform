"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import type { PassbookEntry } from "@/lib/types";
import PassbookTable from "./PassbookTable";
import styles from "./page.module.css";

type Filter = "all" | "in" | "out";

// the server sends at most this many, newest first
const PASSBOOK_SIZE = 50;

const FILTERS: { value: Filter; label: string; matches: (entry: PassbookEntry) => boolean }[] = [
  { value: "all", label: "All", matches: () => true },
  { value: "in", label: "Money in", matches: (entry) => entry.amountPaise > 0 },
  { value: "out", label: "Money out", matches: (entry) => entry.amountPaise < 0 },
];

// Back needs the full list at once to return to the same place in it
let lastEntries: PassbookEntry[] | null = null;

export default function PassbookPage() {
  const [entries, setEntries] = useState(lastEntries);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      lastEntries = await api<PassbookEntry[]>("/passbook");
      setEntries(lastEntries);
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

  const matches = FILTERS.find((option) => option.value === filter)!.matches;
  const shown = (entries ?? []).filter(matches);
  const hasOlder = entries?.length === PASSBOOK_SIZE;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Passbook</h1>
          <p className="hint">Money in and out of your wallet</p>
        </div>
      </div>

      <section className="card" aria-busy={entries === null && !error}>
        {entries && entries.length > 0 && (
          <div className="chips" role="group" aria-label="Show">
            {FILTERS.map((option) => (
              <button key={option.value} type="button" aria-pressed={filter === option.value} onClick={() => setFilter(option.value)}>
                {option.label}
              </button>
            ))}
          </div>
        )}

        {entries === null && !error && <div className={`skeleton ${styles.loading}`} />}
        {error && (
          <div className="empty load-error">
            <p role="alert">{error}</p>
            <button type="button" className="secondary small" onClick={retry}>
              Try again
            </button>
          </div>
        )}
        {entries?.length === 0 && (
          <p className="empty">
            No money in or out yet. <Link href="/add-money">Add money</Link> to get started.
          </p>
        )}
        {entries && entries.length > 0 && shown.length === 0 && (
          <p className="empty">
            No money {filter} {hasOlder ? `in your latest ${PASSBOOK_SIZE} entries` : "yet"}.
          </p>
        )}
        {entries && shown.length > 0 && <PassbookTable entries={entries} show={matches} showBalance />}
        {hasOlder && <p className={`hint ${styles.more}`}>Showing your latest {PASSBOOK_SIZE} entries</p>}
      </section>
    </div>
  );
}
