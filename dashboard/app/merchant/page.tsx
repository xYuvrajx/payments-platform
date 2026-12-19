"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMe } from "@/components/AuthGuard";
import Icon from "@/components/Icon";
import { api, ApiError } from "@/lib/api";
import { formatPaise } from "@/lib/money";
import { isWaiting } from "@/lib/payments";
import type { ApiKey, PaymentRequest, WebhookDelivery, WebhookSettings } from "@/lib/types";
import { useNow } from "@/lib/useNow";
import PaymentsTable from "./PaymentsTable";
import styles from "./page.module.css";

type Overview = {
  payments: PaymentRequest[];
  keys: ApiKey[];
  webhook: WebhookSettings;
  deliveries: WebhookDelivery[];
};

export default function OverviewPage() {
  const { me, reloadMe } = useMe();
  const [overview, setOverview] = useState<Overview | null>(null);
  // isWaiting() reads the clock, so this re-renders the page for requests that expire while it's open
  useNow(30_000);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api<PaymentRequest[]>("/merchant/payments"),
      api<ApiKey[]>("/merchant/api-keys"),
      api<WebhookSettings>("/merchant/webhook"),
      api<WebhookDelivery[]>("/merchant/webhook-deliveries"),
    ])
      .then(([payments, keys, webhook, deliveries]) => setOverview({ payments, keys, webhook, deliveries }))
      .catch((e) => {
        if (!(e instanceof ApiError)) throw e;
        setError(e.message);
      });
    // Money may have come in since the balance loaded. If this fails, the one on screen stays
    reloadMe().catch(() => {});
  }, [reloadMe]);

  const waiting = overview?.payments.filter(isWaiting) ?? [];
  const waitingTotal = waiting.reduce((total, payment) => total + payment.amountPaise, 0);
  const failed = overview?.deliveries.filter((delivery) => delivery.status === "DEAD").length ?? 0;
  // While loading it holds the skeleton; a shop with no payments gets the checklist instead
  const showLatest = overview ? overview.payments.length > 0 : !error;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{me.businessName}</h1>
          <p className="hint">{me.upiId}</p>
        </div>
        <Link href="/merchant/request" className="button-link">
          <Icon name="receive" size={18} />
          Request a payment
        </Link>
      </div>

      {error && (
        <p className="notice failure" role="alert">
          {error}
        </p>
      )}

      {overview?.payments.length === 0 && <SetUp overview={overview} />}

      <div className={styles.figures}>
        <section className={styles.balance} aria-labelledby="balance-title">
          <p id="balance-title" className={styles.label}>
            Balance
          </p>
          <p className={styles.number}>{formatPaise(me.balancePaise)}</p>
          <p className={styles.note}>After the 2% fee and refunds</p>
        </section>

        <Link href="/merchant/payments?show=waiting" className={styles.figure}>
          <span className={styles.label}>Waiting to be paid</span>
          <b className={styles.number}>{overview ? waiting.length : "–"}</b>
          <span className={styles.note}>
            {!overview ? "\u00a0" : waiting.length > 0 ? `${formatPaise(waitingTotal)} in total` : "Nothing waiting"}
          </span>
          <Icon name="chevron" size={18} />
        </Link>

        <Link href="/merchant/webhooks" className={styles.figure}>
          <span className={styles.label}>Failed webhooks</span>
          <b className={`${styles.number} ${failed > 0 ? styles.bad : ""}`}>{overview ? failed : "–"}</b>
          <span className={styles.note}>{!overview ? "\u00a0" : failed > 0 ? "Needs a replay" : "Nothing to replay"}</span>
          <Icon name="chevron" size={18} />
        </Link>
      </div>

      {showLatest && (
        <section className="card" aria-labelledby="recent-title">
          <div className="card-head">
            <h2 id="recent-title">Latest payments</h2>
            {overview && <Link href="/merchant/payments">See all</Link>}
          </div>
          {overview ? <PaymentsTable payments={overview.payments.slice(0, 5)} /> : <div className={`skeleton ${styles.loading}`} />}
        </section>
      )}
    </div>
  );
}

// What a new shop does first; the card goes away with the first payment
function SetUp({ overview }: { overview: Overview }) {
  const steps = [
    {
      done: false,
      title: "Request a payment",
      text: "Send it to a customer's UPI ID, or make a link anyone can pay.",
      href: "/merchant/request",
    },
    {
      done: overview.keys.some((key) => key.revokedAt === null),
      title: "Create an API key",
      text: "So your own server can request payments.",
      href: "/merchant/api-keys",
    },
    {
      done: overview.webhook.url !== null,
      title: "Set your webhook URL",
      text: "We tell your server when a payment is paid, declined, expired or refunded.",
      href: "/merchant/webhooks",
    },
  ];

  return (
    <section className="card" aria-labelledby="setup-title">
      <div className="card-head">
        <h2 id="setup-title">Get set up</h2>
        <span className="hint">
          {steps.filter((step) => step.done).length} of {steps.length} done
        </span>
      </div>
      <ol className={styles.steps}>
        {steps.map((step, index) => (
          <li key={step.href}>
            <Link href={step.href} className={`${styles.step} ${step.done ? styles.stepDone : ""}`}>
              <span className={styles.stepMark} aria-hidden="true">
                {step.done ? <Icon name="check" size={16} /> : index + 1}
              </span>
              <span className={styles.stepText}>
                <b>{step.title}</b>
                <span className="hint">{step.done ? "Done" : step.text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
