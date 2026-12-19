import type { ComponentProps } from "react";
import styles from "./PinInput.module.css";

type Props = Omit<ComponentProps<"input">, "type" | "value"> & { value: string };

// Four boxes drawn over one invisible text input. A password input would make the browser
// treat the form as a login and fill in a saved email and password
export default function PinInput({ value, ...props }: Props) {
  return (
    <span className={styles.pin}>
      <input {...props} value={value} type="text" inputMode="numeric" pattern="\d{4}" maxLength={4} autoComplete="off" spellCheck={false} className={styles.input} />
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={styles.box} data-filled={i < value.length} data-next={i === Math.min(value.length, 3)} aria-hidden="true" />
      ))}
    </span>
  );
}
