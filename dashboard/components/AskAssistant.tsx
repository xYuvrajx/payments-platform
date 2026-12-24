"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Icon from "./Icon";
import styles from "./AskAssistant.module.css";

type Entry = { question: string; answer?: string; error?: string };

const SUGGESTIONS = ["How does it stop double payments?", "What happens if a webhook fails?", "Can two transfers deadlock?"];

type ButtonProps = { className?: string; onClick: () => void; children: ReactNode };

export default function AskAssistant({ className, children }: { className?: string; children: ReactNode }) {
  const { openAssistant, assistant } = useAssistant();

  return (
    <>
      <AskButton className={className} onClick={openAssistant}>
        {children}
      </AskButton>
      {assistant}
    </>
  );
}

export function AskButton({ className = "", onClick, children }: ButtonProps) {
  return (
    <button type="button" className={`${styles.button} ${className}`} onClick={onClick} aria-haspopup="dialog">
      <Icon name="ask" />
      {children}
    </button>
  );
}

// one dialog that several buttons can open
export function useAssistant() {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const openedAt = useRef(0);
  const pressedBackdrop = useRef(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    log.current?.lastElementChild?.scrollIntoView({ block: "start" });
  }, [entries]);

  function openAssistant() {
    dialog.current?.showModal();
    openedAt.current = performance.now();
    moveFocus();
  }

  // on phones the keyboard would cover the suggestions and answers
  function moveFocus() {
    const target = window.matchMedia("(pointer: fine)").matches ? input : heading;
    target.current?.focus();
  }

  async function ask(question: string) {
    if (busy) return;
    setBusy(true);
    setEntries((all) => [...all.filter((entry) => !entry.error), { question }]);

    const result = await send(question);
    setEntries((all) => [...all.slice(0, -1), { question, ...result }]);
    setBusy(false);
  }

  // the pressed button goes away
  function askFromButton(question: string) {
    ask(question);
    moveFocus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || busy) return;
    setDraft("");
    ask(question);
  }

  const assistant = (
    <dialog
      ref={dialog}
      className={styles.dialog}
      onMouseDown={(e) => {
        // the second click of a double click on the button lands on the backdrop
        pressedBackdrop.current = e.target === e.currentTarget && performance.now() - openedAt.current > 400;
      }}
      onClick={(e) => {
        // a drag that starts inside and ends outside also clicks the dialog
        if (e.target === e.currentTarget && pressedBackdrop.current) e.currentTarget.close();
      }}
      aria-label="Ask AI about this"
    >
      <div className={styles.body}>
        <div className={styles.head}>
          <h2 ref={heading} tabIndex={-1}>
            Ask AI about this
          </h2>
          <button type="button" className={`ghost ${styles.close}`} onClick={() => dialog.current?.close()} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>

        <div ref={log} className={styles.log} role="log" tabIndex={0} aria-label="Questions and answers">
          {entries.length === 0 && (
            <div className={styles.start}>
              <p>Answers come from the project&apos;s README and docs. Try one of these, or ask your own.</p>
              {SUGGESTIONS.map((question) => (
                <button key={question} type="button" className={`secondary ${styles.suggestion}`} onClick={() => askFromButton(question)}>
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
                  <button type="button" className="link" onClick={() => askFromButton(entry.question)}>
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
  );

  return { openAssistant, assistant };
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
