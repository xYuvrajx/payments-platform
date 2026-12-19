import styles from "./FieldError.module.css";

export default function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <span className={styles.error} role="alert">
      {message}
    </span>
  );
}
