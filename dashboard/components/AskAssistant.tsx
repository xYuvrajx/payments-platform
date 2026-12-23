"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Icon from "./Icon";
import styles from "./AskAssistant.module.css";

type Entry = { question: string; answer?: string; error?: string };

const SUGGESTIONS = ["How does it stop double payments?", "What happens if a webhook fails?", "Can two transfers deadlock?"];

export default function AskAssistant({ className, children }: { className?: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [entries]);

  function open() {
    dialog.current?.showModal();
    // on phones the keyboard would cover the suggestions
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }

  async function ask(question: string) {
    if (busy) return;
    setBusy(true);
    setEntries((all) => [...all.filter((entry) => !entry.error), { question }]);

    const result = await send(question);
    setEntries((all) => [...all.slice(0, -1), { question, ...result }]);
    setBusy(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || busy) return;
    setDraft("");
    ask(question);
  }

  return (
    <>
      <button type="button" className={className} onClick={open} aria-haspopup="dialog">
        <Icon name="ask" />
        {children}
      </button>

      <dialog
        ref={dialog}
        className={styles.dialog}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        aria-label="Ask about this project"
      >
        <div className={styles.body}>
          <div className={styles.head}>
            <h2>Ask about this project</h2>
            <button type="button" className={`ghost ${styles.close}`} onClick={() => dialog.current?.close()} aria-label="Close">
              <Icon name="close" />
            </button>
          </div>

          <div ref={log} className={styles.log} role="log" tabIndex={0} aria-label="Questions and answers">
            {entries.length === 0 && (
              <div className={styles.start}>
                <p>Answers come from the project&apos;s README and docs. Try one of these, or ask your own.</p>
                {SUGGESTIONS.map((question) => (
                  <button key={question} type="button" className={`secondary ${styles.suggestion}`} onClick={() => ask(question)}>
                    {question}
                    <Icon name="chevron" size={16} />
                  </button>
                ))}
              </div>
            )}

            {entries.map((entry, index) => (
              <div key={index} className={styles.entry}>
                <p className={styles.question}>{entry.question}</p>
                {entry.answer && <p className={styles.answer}>{withCode(entry.answer)}</p>}
                {entry.error && (
                  <div className={`notice failure ${styles.failed}`}>
                    <p>{entry.error}</p>
                    <button type="button" className="link" onClick={() => ask(entry.question)}>
                      Try again
                    </button>
                  </div>
                )}
                {!entry.answer && !entry.error && <p className={styles.waiting}>Reading the docs…</p>}
              </div>
            ))}
          </div>

          <form className={styles.form} onSubmit={submit}>
            <input
              ref={input}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={500}
              placeholder="Ask a question"
              aria-label="Your question"
              autoComplete="off"
              enterKeyHint="send"
            />
            <button type="submit" aria-disabled={busy || !draft.trim()}>
              Ask
            </button>
          </form>
          <p className="hint">Written by AI, so check anything important. Each question is answered on its own.</p>
        </div>
      </dialog>
    </>
  );
}

async function send(question: string): Promise<Pick<Entry, "answer" | "error">> {
  try {
    const response = await fetch("/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
      signal: AbortSignal.timeout(45_000),
    });
    const data = await response.json();
    if (response.ok && data.answer) return { answer: data.answer };
    return { error: data.detail ?? "Something went wrong." };
  } catch {
    return { error: "Can't reach the assistant. Check your connection." };
  }
}

// the answers mark code with backticks
function withCode(text: string) {
  return text.split("`").map((part, index) => (index % 2 ? <code key={index}>{part}</code> : part));
}
