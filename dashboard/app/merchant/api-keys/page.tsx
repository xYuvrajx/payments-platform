"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import Badge from "@/components/Badge";
import ConfirmDialog from "@/components/ConfirmDialog";
import CopyButton from "@/components/CopyButton";
import FieldError from "@/components/FieldError";
import { api, ApiError } from "@/lib/api";
import { ignoreHeldEnter } from "@/lib/keyboard";
import { formatDateTime } from "@/lib/money";
import type { ApiKey, CreatedApiKey } from "@/lib/types";
import styles from "./page.module.css";

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [keysError, setKeysError] = useState("");
  const [name, setName] = useState("");
  const [newKeys, setNewKeys] = useState<CreatedApiKey[]>([]);
  const [revoking, setRevoking] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");
  const createButton = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    setKeysError("");
    try {
      setKeys(await api<ApiKey[]>("/merchant/api-keys"));
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      setKeys(null);
      setKeysError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNameError("");
    try {
      const created = await api<CreatedApiKey>("/merchant/api-keys", { method: "POST", body: { name } });
      setNewKeys((unsaved) => [created, ...unsaved]);
      setName("");
      load();
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      if (e.fieldErrors.name) setNameError(`Name ${e.fieldErrors.name}`);
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function removeNewKey(id: number) {
    setNewKeys((unsaved) => unsaved.filter((key) => key.id !== id));
  }

  async function revoke(id: number) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`/merchant/api-keys/${id}`, { method: "DELETE" });
      closeRevoked(id);
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      setError(e.message);
      // 409 means it was already revoked elsewhere
      if (e.status === 409) closeRevoked(id);
    } finally {
      setBusy(false);
    }
  }

  function closeRevoked(id: number) {
    // close the dialog before moving focus to Create key
    flushSync(() => setRevoking(null));
    createButton.current?.focus();
    removeNewKey(id);
    load();
  }

  const revokingKey = keys?.find((key) => key.id === revoking);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>API keys</h1>
          <p className="hint">Your server sends a key with every request to /v1. Keep keys on your server, never in an app or web page.</p>
        </div>
      </div>

      {error && revoking === null && (
        <p className="notice failure" role="alert">
          {error}
        </p>
      )}

      {newKeys.map((created) => (
        <NewKey
          key={created.id}
          created={created}
          onDone={() => {
            removeNewKey(created.id);
            createButton.current?.focus();
          }}
        />
      ))}

      <section className="card" aria-labelledby="create-title">
        <h2 id="create-title">Create a key</h2>
        <form className={styles.create} onSubmit={create} onKeyDown={ignoreHeldEnter}>
          <label>
            Key name
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError("");
              }}
              required
              maxLength={100}
              placeholder="e.g. Shop server"
              aria-invalid={!!nameError}
            />
            <FieldError message={nameError} />
            {!nameError && <span className="hint">Name it after the server that will use it.</span>}
          </label>
          <button type="submit" ref={createButton} aria-disabled={busy}>
            {busy && revoking === null ? "Creating…" : "Create key"}
          </button>
        </form>
      </section>

      <section className="card" aria-labelledby="keys-title">
        <h2 id="keys-title">Your keys</h2>
        {keys === null && !keysError && <div className={`skeleton ${styles.loading}`} />}
        {keysError && (
          <div className="empty load-error">
            <p role="alert">{keysError}</p>
            <button type="button" className="secondary small" onClick={load}>
              Try again
            </button>
          </div>
        )}
        {keys?.length === 0 && <p className="empty">No keys yet. Create one above, then put it on your server.</p>}
        {keys && keys.length > 0 && (
          <table className={`table ${styles.table}`}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Created</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {keys.map((key) => (
                <tr key={key.id}>
                  <td className={styles.name}>{key.name}</td>
                  <td className={styles.date}>{formatDateTime(key.createdAt)}</td>
                  <td className={styles.status}>{key.revokedAt ? <Badge tone="muted">Revoked</Badge> : <Badge tone="info">Active</Badge>}</td>
                  <td className={styles.actions}>
                    {!key.revokedAt && (
                      <button
                        type="button"
                        className="secondary small"
                        aria-label={`Revoke ${key.name}`}
                        aria-disabled={busy}
                        onClick={() => {
                          if (busy) return;
                          setError("");
                          setRevoking(key.id);
                        }}
                      >
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" aria-labelledby="api-title">
        <div className={styles.cardTitle}>
          <h2 id="api-title">What your server can call</h2>
          <p className="hint">
            Send your key in an <code>Authorization: Bearer</code> header, to this dashboard&apos;s address.
          </p>
        </div>
        <ul className={styles.endpoints}>
          <li>
            <code>
              <span className={styles.method}>POST</span>
              <span className={styles.path}>/v1/payment-requests</span>
            </code>
            <span className="hint">Ask for a payment. Body: customerUpiId (leave it out for a payment link), amountPaise, orderRef and expiresInMinutes (1 to 1440).</span>
          </li>
          <li>
            <code>
              <span className={styles.method}>GET</span>
              <span className={styles.path}>/v1/payment-requests/&#123;id&#125;</span>
            </code>
            <span className="hint">See a request; its status is PENDING, APPROVED, DECLINED, EXPIRED or REFUNDED.</span>
          </li>
          <li>
            <code>
              <span className={styles.method}>POST</span>
              <span className={styles.path}>/v1/payment-requests/&#123;id&#125;/refunds</span>
            </code>
            <span className="hint">Refund all or part of a paid request. Body: amountPaise.</span>
          </li>
        </ul>
        <p className="hint">
          Every POST needs an <code>Idempotency-Key</code> header, such as your order ID. Send the same request again with the same key and it never charges or refunds twice.
        </p>
      </section>

      {revokingKey && (
        <ConfirmDialog
          title={`Revoke “${revokingKey.name}”?`}
          cancelLabel="Keep key"
          confirmLabel={busy ? "Revoking…" : "Revoke key"}
          busy={busy}
          error={error}
          onConfirm={() => revoke(revokingKey.id)}
          onClose={() => {
            setRevoking(null);
            setError("");
          }}
        >
          Requests that use this key fail straight away. You can&apos;t undo this.
        </ConfirmDialog>
      )}
    </div>
  );
}

// shown only once because the server stores a hash
function NewKey({ created, onDone }: { created: CreatedApiKey; onDone: () => void }) {
  const example = [
    `curl -X POST ${window.location.origin}/v1/payment-requests \\`,
    `  -H "Authorization: Bearer ${created.key}" \\`,
    `  -H "Idempotency-Key: order-1042" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{`,
    `    "customerUpiId": "aman.verma@pay",`,
    `    "amountPaise": 49900,`,
    `    "orderRef": "#1042",`,
    `    "expiresInMinutes": 30`,
    `  }'`,
  ].join("\n");

  const titleId = `new-key-${created.id}`;

  return (
    <section className={`card ${styles.newKey}`} aria-labelledby={titleId}>
      <h2 id={titleId}>Copy your new key now</h2>
      <p className="notice warn" role="status">
        This is the only time we show the “{created.name}” key. Store it on your server now; if you lose it, revoke it and create another.
      </p>
      <div className={styles.keyRow}>
        <code className="secret">{created.key}</code>
        <CopyButton text={created.key} label="Copy key" className="" />
      </div>
      <div className={styles.example}>
        <div className={styles.exampleHead}>
          <span className="hint">Try it: this asks aman.verma@pay for ₹499</span>
          <CopyButton text={example} label="Copy" />
        </div>
        <pre tabIndex={0} role="group" aria-label="Example request">
          {example}
        </pre>
      </div>
      <div className={styles.done}>
        <button type="button" className="secondary" onClick={onDone}>
          I&apos;ve saved it
        </button>
      </div>
    </section>
  );
}
