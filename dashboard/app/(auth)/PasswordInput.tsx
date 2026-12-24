"use client";

import { useState, type ComponentProps } from "react";
import styles from "./PasswordInput.module.css";

export default function PasswordInput(props: Omit<ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);

  return (
    <span className={styles.box}>
      <input {...props} type={visible ? "text" : "password"} />
      {/* pressing it keeps the caret in the field */}
      <button
        type="button"
        className={styles.reveal}
        aria-label={visible ? "Hide password" : "Show password"}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setVisible(!visible)}
      >
        {visible ? "Hide" : "Show"}
      </button>
    </span>
  );
}
