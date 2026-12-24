"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useMe } from "@/components/AuthGuard";
import Icon from "@/components/Icon";
import { api, ApiError } from "@/lib/api";
import { formatPaise } from "@/lib/money";
import { isWaiting } from "@/lib/payments";
import type { ApiKey, PaymentRequest, WebhookDelivery, WebhookSettings } from "@/lib/types";
import PaymentsTable from "./PaymentsTable";
import { useRefreshWhileWaiting } from "./useRefreshWhileWaiting";
import styles from "./page.module.css";

type Overview = {
  payments: PaymentRequest[];
  keys: ApiKey[];
  webhook: WebhookSettings;
  deliveries: WebhookDelivery[];
};

export default function OverviewPage() {
  const { me, reloadMe } = useMe();
  const [overview, setOverview] = useState<Partial<Overview>>({});
  const [error, setError] = useState("");
  const { payments, keys, webhook, deliveries } = overview;

  const load = useCallback(async () => {
    setError("");
    reloadMe().catch(() => {});
    const results = await Promise.allSettled([
      api<PaymentRequest[]>("/merchant/payments"),
      api<ApiKey[]>("/merchant/api-keys"),
      api<WebhookSettings>("/merchant/webhook"),
      api<WebhookDelivery[]>("/merchant/webhook-deliveries"),
    ]);
    const [payments, keys, webhook, deliveries] = results;
    setOverview((old) => ({
      payments: loaded(payments) ?? old.payments,
      keys: loaded(keys) ?? old.keys,
      webhook: loaded(webhook) ?? old.webhook,
      deliveries: loaded(deliveries) ?? old.deliveries,
    }));
    const failure = results.find((result) => result.status === "rejected");
    if (!failure) return;
    if (!(failure.reason instanceof ApiError)) throw failure.reason;
    setError(failure.reason.message);
  }, [reloadMe]);

  const refreshPayments = useCallback(() => {
    api<PaymentRequest[]>("/merchant/payments")
      .then((payments) => setOverview((old) => ({ ...old, payments })))
      .catch(() => {});
    reloadMe().catch(() => {});
  }, [reloadMe]);

  useEffect(() => {
    load();
  }, [load]);

  useRefreshWhileWaiting(payments, refreshPayments);

  const waiting = payments?.filter(isWaiting) ?? [];
  const waitingTotal = waiting.reduce((total, payment) => total + payment.amountPaise, 0);
  const failed = deliveries?.filter((delivery) => delivery.status === "DEAD").length ?? 0;
  const showLatest = payments ? payments.length > 0 : !error;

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
        <div className={`notice failure ${styles.loadError}`}>
          <p role="alert">{error}</p>
          <button type="button" className="secondary small" onClick={load}>
            Try again
          </button>
        </div>
      )}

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
          <b className={styles.number}>{payments ? waiting.length : "–"}</b>
          <span className={styles.note}>
            {!payments ? "\u00a0" : waiting.length > 0 ? `${formatPaise(waitingTotal)} in total` : "Nothing waiting"}
          </span>
          <Icon name="chevron" size={18} />
        </Link>

        <Link href="/merchant/webhooks" className={styles.figure}>
          <span className={styles.label}>Failed webhooks</span>
          <b className={`${styles.number} ${failed > 0 ? styles.bad : ""}`}>{deliveries ? failed : "–"}</b>
          <span className={styles.note}>{!deliveries ? "\u00a0" : failed > 0 ? "Needs a replay" : "Nothing to replay"}</span>
          <Icon name="chevron" size={18} />
        </Link>
      </div>

      {showLatest && (
        <section className="card" aria-labelledby="recent-title">
          <div className="card-head">
            <h2 id="recent-title">Latest payments</h2>
            {payments && <Link href="/merchant/payments">See all</Link>}
          </div>
          {payments ? <PaymentsTable payments={payments.slice(0, 5)} /> : <div className={`skeleton ${styles.loading}`} />}
        </section>
      )}

      {payments?.length === 0 && keys && webhook && <SetUp keys={keys} webhook={webhook} />}
    </div>
  );
}

function loaded<T>(result: PromiseSettledResult<T>) {
  return result.status === "fulfilled" ? result.value : undefined;
}

function SetUp({ keys, webhook }: Pick<Overview, "keys" | "webhook">) {
  const steps = [
    {
      done: false,
      title: "Request a payment",
      text: "Send it to a customer's UPI ID, or make a link anyone can pay.",
      href: "/merchant/request",
    },
    {
      done: keys.some((key) => key.revokedAt === null),
      title: "Create an API key",
      text: "So your own server can request payments.",
      href: "/merchant/api-keys",
    },
    {
      done: webhook.url !== null,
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
