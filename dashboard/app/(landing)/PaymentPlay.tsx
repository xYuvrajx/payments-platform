"use client";

import { useState, type MouseEvent } from "react";
import Badge, { type Tone } from "@/components/Badge";
import LedgerSheet, { type LedgerRow } from "@/components/LedgerSheet";
import { ignoreHeldEnter } from "@/lib/keyboard";
import styles from "./PaymentPlay.module.css";

type Step = {
  tone: Tone;
  badge: string;
  detail: string;
  action: string;
  ledgerTitle: string;
  rows: LedgerRow[];
};

// the same split the server posts: a 2% fee, kept when the shop refunds
const STEPS: Step[] = [
  {
    tone: "pending",
    badge: "Payment request",
    detail: "Order #327",
    action: "Pay ₹320.00",
    ledgerTitle: "In the ledger: your last payment",
    rows: [
      { name: "You", paise: -49_900 },
      { name: "Corner Books", paise: 48_902 },
      { name: "Platform fee, 2%", paise: 998 },
    ],
  },
  {
    tone: "in",
    badge: "Paid",
    detail: "Order #327 · the shop has been told",
    action: "Now refund ₹100 as the shop",
    ledgerTitle: "In the ledger: order #327",
    rows: [
      { name: "You", paise: -32_000 },
      { name: "Blue Cup Coffee", paise: 31_360 },
      { name: "Platform fee, 2%", paise: 640 },
    ],
  },
  {
    tone: "info",
    badge: "Partly refunded",
    detail: "Order #327 · ₹100.00 is back with you",
    action: "Start again",
    ledgerTitle: "In the ledger: refund for order #327",
    rows: [
      { name: "Blue Cup Coffee", paise: -10_000 },
      { name: "You", paise: 10_000 },
    ],
  },
];

export default function PaymentPlay() {
  const [index, setIndex] = useState(0);
  const step = STEPS[index];

  // a double click would skip the paid step
  function advance(event: MouseEvent) {
    if (event.detail > 1) return;
    setIndex((index + 1) % STEPS.length);
  }

  return (
    <div className={styles.play}>
      <div className={styles.request}>
        <Badge tone={step.tone}>{step.badge}</Badge>
        <p className={styles.line}>
          <span>Blue Cup Coffee</span>
          <b>₹320.00</b>
        </p>
        <p className={styles.detail}>{step.detail}</p>
        <button type="button" className={index === 0 ? undefined : "secondary"} onClick={advance} onKeyDown={ignoreHeldEnter}>
          {step.action}
        </button>
      </div>

      <div className={styles.ledger} aria-live="polite">
        {/* a new key writes the rows in again */}
        <LedgerSheet key={index} title={step.ledgerTitle} rows={step.rows} className={index === 0 ? "" : styles.written} />
      </div>
    </div>
  );
}
