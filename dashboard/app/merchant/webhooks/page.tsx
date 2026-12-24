"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import Badge, { type Tone } from "@/components/Badge";
import ConfirmDialog from "@/components/ConfirmDialog";
import CopyButton from "@/components/CopyButton";
import FieldError from "@/components/FieldError";
import Icon from "@/components/Icon";
import { api, ApiError } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import { formatDateTime, formatPaise } from "@/lib/money";
import type { WebhookDelivery, WebhookSettings } from "@/lib/types";
import styles from "./page.module.css";

export default function WebhooksPage() {
  const [settings, setSettings] = useState<WebhookSettings | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[] | null>(null);
  const [url, setUrl] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [confirmingRotate, setConfirmingRotate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [deliveriesNotice, setDeliveriesNotice] = useState("");
  const [replayError, setReplayError] = useState<{ id?: number; message: string } | null>(null);
  const [secretNotice, setSecretNotice] = useState("");
  const [deliveriesError, setDeliveriesError] = useState("");
  const [settingsError, setSettingsError] = useState("");
  const [error, setError] = useState("");
  const [urlError, setUrlError] = useState("");
  const rotateButton = useRef<HTMLButtonElement>(null);
  const refreshButton = useRef<HTMLButtonElement>(null);

  const loadDeliveries = useCallback(async () => {
    setDeliveriesError("");
    try {
      setDeliveries(await api<WebhookDelivery[]>("/merchant/webhook-deliveries"));
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      setDeliveries(null);
      setDeliveriesError(e.message);
    }
  }, []);

  const loadSettings = useCallback(async () => {
    setSettingsError("");
    try {
      const loaded = await api<WebhookSettings>("/merchant/webhook");
      setSettings(loaded);
      setUrl((typed) => typed || (loaded.url ?? ""));
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      setSettingsError(e.message);
    }
  }, []);

  useEffect(() => {
    loadSettings();
    loadDeliveries();
  }, [loadSettings, loadDeliveries]);

  useEffect(() => {
    if (!deliveries?.some((delivery) => delivery.status === "PENDING" && delivery.attempts === 0)) return;
    const timer = setTimeout(() => {
      api<WebhookDelivery[]>("/merchant/webhook-deliveries")
        .then(setDeliveries)
        .catch(() => {});
    }, 2000);
    return () => clearTimeout(timer);
  }, [deliveries]);

  async function run(action: () => Promise<void>, showError: (message: string) => void = setError) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setSecretNotice("");
    setDeliveriesNotice("");
    setError("");
    setReplayError(null);
    try {
      await action();
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      showError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // a late settings load would put the old URL back
    if (busy || !settings) return;
    setBusy(true);
    setSaving(true);
    setNotice("");
    setSecretNotice("");
    setError("");
    setUrlError("");
    try {
      setSettings(await api<WebhookSettings>("/merchant/webhook", { method: "PUT", body: { url } }));
      setNotice("Webhook URL saved. New events and retries go there from now on.");
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      if (e.fieldErrors.url) setUrlError(`URL ${e.fieldErrors.url}`);
      else setError(e.message);
    } finally {
      setBusy(false);
      setSaving(false);
    }
  }

  function rotateSecret() {
    run(async () => {
      setSettings(await api<WebhookSettings>("/merchant/webhook/secret", { method: "POST" }));
      setShowSecret(true);
      setSecretNotice("New signing secret made. Put it on your server: deliveries are signed with it from now on.");
      // the dialog must be gone before Rotate can take focus
      flushSync(() => setConfirmingRotate(false));
      rotateButton.current?.focus();
    });
  }

  function replay(delivery: WebhookDelivery) {
    run(async () => {
      const pressed = document.activeElement;
      await api(`/merchant/webhook-deliveries/${delivery.id}/replay`, { method: "POST" });
      await loadDeliveries();
      // the pressed button goes away
      if (document.activeElement === pressed) refreshButton.current?.focus();
    }, (message) => setReplayError({ id: delivery.id, message }));
  }

  function replayFailed() {
    run(async () => {
      const pressed = document.activeElement;
      const { replayedCount } = await api<{ replayedCount: number }>("/merchant/webhook-deliveries/replay-failed", { method: "POST" });
      if (replayedCount === 0) setDeliveriesNotice("No failed deliveries left to send again.");
      else setDeliveriesNotice(replayedCount === 1 ? "Sending 1 failed delivery again." : `Sending ${replayedCount} failed deliveries again.`);
      await loadDeliveries();
      if (document.activeElement === pressed) refreshButton.current?.focus();
    }, (message) => setReplayError({ message }));
  }

  const failed = deliveries?.filter((delivery) => delivery.status === "DEAD").length ?? 0;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Webhooks</h1>
          <p className="hint">We POST to your server when a payment is paid, declined, expired or refunded.</p>
        </div>
      </div>

      {notice && (
        <p className="notice info" role="status">
          {notice}
        </p>
      )}
      {error && !confirmingRotate && (
        <p className="notice failure" role="alert">
          {error}
        </p>
      )}

      <section className="card" aria-labelledby="endpoint-title">
        <h2 id="endpoint-title">Endpoint</h2>
        {settingsError ? (
          <div className="empty load-error">
            <p role="alert">{settingsError}</p>
            <button type="button" className="secondary small" onClick={loadSettings}>
              Try again
            </button>
          </div>
        ) : (
          <>
            <form className={styles.urlForm} onSubmit={saveUrl} onKeyDown={ignoreHeldEnter}>
              <label>
                Your server&apos;s URL
                <input
                  type="url"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    setUrlError("");
                  }}
                  required
                  placeholder={settings ? "https://your-shop.example/webhooks" : ""}
                  aria-invalid={!!urlError}
                />
                <FieldError message={urlError} />
                {!urlError && <span className="hint">We POST payment.approved, payment.declined, payment.expired and payment.refunded events here. Answer with a 2xx within 10 seconds.</span>}
              </label>
              <button type="submit" aria-disabled={busy || !settings}>
                {saving ? "Saving…" : "Save"}
              </button>
            </form>
            {settings && !settings.url && <p className={`notice warn ${styles.offNotice}`}>Webhooks are off until you save a URL. Events aren&apos;t kept to send later.</p>}
            <div className={styles.secretField}>
              <h3 className={styles.label}>Signing secret</h3>
              {settings ? (
                <div className={styles.secretRow}>
                  <code className="secret">{showSecret ? settings.secret : `${settings.secret.slice(0, 6)}${"•".repeat(20)}`}</code>
                  <button type="button" className="secondary" onClick={() => setShowSecret(!showSecret)}>
                    {showSecret ? "Hide" : "Show"}
                  </button>
                  <CopyButton text={settings.secret} className="secondary" />
                  <button
                    type="button"
                    className="secondary"
                    ref={rotateButton}
                    aria-disabled={busy}
                    onClick={() => {
                      if (busy) return;
                      setError("");
                      setConfirmingRotate(true);
                    }}
                  >
                    Rotate
                  </button>
                </div>
              ) : (
                <div className={`skeleton ${styles.secretLoading}`} />
              )}
              {secretNotice && (
                <p className="notice info" role="status">
                  {secretNotice}
                </p>
              )}
              <p className="hint">
                Each delivery has an <code>X-Pay-Signature: t=…,v1=…</code> header. To check it, compute the HMAC-SHA256 of <code>t + &quot;.&quot; + body</code> with this secret, in hex, and
                compare it with v1. Turn away deliveries whose t is more than 5 minutes old.
              </p>
            </div>
          </>
        )}
      </section>

      <section className="card" aria-labelledby="deliveries-title">
        <div className="card-head">
          <h2 id="deliveries-title">Deliveries</h2>
          <div className={styles.headButtons}>
            {failed > 0 && (
              <button type="button" className="secondary small" aria-disabled={busy} onClick={replayFailed}>
                Replay {failed} failed
              </button>
            )}
            <button type="button" className="secondary small" ref={refreshButton} aria-disabled={busy} onClick={() => run(loadDeliveries)}>
              <Icon name="refresh" size={16} />
              Refresh
            </button>
          </div>
        </div>
        {deliveriesNotice && (
          <p className="notice info" role="status">
            {deliveriesNotice}
          </p>
        )}
        {replayError && !replayError.id && (
          <p className="notice failure" role="alert">
            {replayError.message}
          </p>
        )}

        {deliveries === null && !deliveriesError && <div className={`skeleton ${styles.loading}`} />}
        {deliveriesError && (
          <div className="empty load-error">
            <p role="alert">{deliveriesError}</p>
            <button type="button" className="secondary small" onClick={loadDeliveries}>
              Try again
            </button>
          </div>
        )}
        {deliveries?.length === 0 && (
          <p className="empty">
            {settings && !settings.url
              ? "Nothing sent yet. Save your server's URL above to start getting events."
              : "No deliveries yet. One shows up here each time a payment is paid, declined, expired or refunded."}
          </p>
        )}
        {deliveries && deliveries.length > 0 && (
          <table className={`table ${styles.table}`}>
            <thead>
              <tr>
                <th>Event</th>
                <th>Order</th>
                <th>Status</th>
                <th>When</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {deliveries.map((delivery) => {
                const status = deliveryStatus(delivery);
                return (
                  <tr key={delivery.id}>
                    <td className={styles.event}>
                      <code>{delivery.eventType}</code>
                    </td>
                    <td className={styles.order}>
                      {delivery.orderRef}{" "}
                      {/* refund events carry the payment amount, not the refund's */}
                      {delivery.amountPaise !== null && delivery.eventType !== "payment.refunded" && <span className="hint">{formatPaise(delivery.amountPaise)}</span>}
                    </td>
                    <td className={styles.status}>
                      <Badge tone={status.tone}>{status.label}</Badge>
                      {status.detail && (
                        <span className="hint" title={status.detail}>
                          {status.detail}
                        </span>
                      )}
                      {replayError?.id === delivery.id && (
                        <span className={`error ${styles.replayError}`} role="alert">
                          {replayError.message}
                        </span>
                      )}
                    </td>
                    <td className={styles.date}>{formatDateTime(delivery.createdAt)}</td>
                    <td className={styles.actions}>
                      {delivery.status !== "PENDING" && (
                        <button type="button" className={delivery.status === "DEAD" ? "secondary small" : "ghost small"} aria-label={`Replay ${delivery.eventType} for order ${delivery.orderRef}`} aria-disabled={busy} onClick={() => replay(delivery)}>
                          Replay
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {deliveries && deliveries.length > 0 && (
          <p className="hint">
            A delivery that gets no 2xx within 10 seconds is tried again after 1&nbsp;min, 5&nbsp;min, 30&nbsp;min, 2&nbsp;h, 6&nbsp;h, 12&nbsp;h and 24&nbsp;h. After 8 tries it&apos;s marked
            Failed; fix your server, then replay it.
          </p>
        )}
      </section>

      {confirmingRotate && (
        <ConfirmDialog
          title="Rotate the signing secret?"
          cancelLabel="Keep secret"
          confirmLabel={busy ? "Rotating…" : "Rotate secret"}
          busy={busy}
          error={error}
          onConfirm={rotateSecret}
          onClose={() => {
            setConfirmingRotate(false);
            setError("");
          }}
        >
          The old secret stops working straight away, so your server&apos;s signature check fails until you give it the new one.
        </ConfirmDialog>
      )}
    </div>
  );
}

function deliveryStatus(delivery: WebhookDelivery): { label: string; tone: Tone; detail?: string } {
  const lastError = delivery.lastError ?? "no answer";
  if (delivery.status === "DELIVERED") return { label: "Delivered", tone: "muted", detail: tries(delivery.attempts) };
  if (delivery.status === "DEAD") return { label: "Failed", tone: "failure", detail: `${tries(delivery.attempts)} · ${lastError}` };
  if (delivery.attempts === 0) return { label: "Sending", tone: "info" };
  return { label: "Retrying", tone: "pending", detail: `${tries(delivery.attempts)} · next ${formatDateTime(delivery.nextAttemptAt)} · ${lastError}` };
}

function tries(attempts: number) {
  return attempts === 1 ? "1 try" : `${attempts} tries`;
}
