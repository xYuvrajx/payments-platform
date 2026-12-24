"use client";

import { useState } from "react";

export default function CopyButton({ text, label = "Copy", hiddenLabel, className = "secondary small" }: { text: string; label?: string; hiddenLabel?: string; className?: string }) {
  const [result, setResult] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("Copied");
    } catch {
      // clipboard needs https, user can copy by hand
      setResult("Couldn't copy");
    }
    setTimeout(() => setResult(""), 2000);
  }

  return (
    <button type="button" className={className} onClick={copy} aria-live="polite">
      {result || label}
      {hiddenLabel && <span className="sr-only"> {hiddenLabel}</span>}
    </button>
  );
}
