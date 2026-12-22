"use client";

import { useState, type ComponentProps } from "react";
import styles from "./PasswordInput.module.css";

export default function PasswordInput(props: Omit<ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);

  return (
    <span className={styles.box}>
      <input {...props} type={visible ? "text" : "password"} />
      <button type="button" className={styles.reveal} onClick={() => setVisible(!visible)}>
        {visible ? "Hide" : "Show"}
      </button>
    </span>
  );
}
