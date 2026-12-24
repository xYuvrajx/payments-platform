"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, hasToken, saveToken } from "@/lib/api";
import styles from "./DemoButton.module.css";

export default function DemoButton({ className }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // stay busy on success so a second tap can't make another account
  async function start() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (!hasToken()) saveToken((await api<{ token: string }>("/auth/demo", { method: "POST" })).token);
      router.push("/home");
    } catch (e) {
      setBusy(false);
      if (!(e instanceof ApiError)) throw e;
      setError(e.message);
    }
  }

  return (
    <>
      <button type="button" className={className} aria-disabled={busy} onClick={start}>
        {busy ? "Opening demo…" : "Try the demo"}
      </button>
      {error && (
        <p ref={showError} className={`notice failure ${styles.error}`} role="alert">
          {error}
        </p>
      )}
    </>
  );
}

// it lands below the edge of small phones
function showError(message: HTMLElement | null) {
  message?.scrollIntoView({ block: "nearest" });
}
