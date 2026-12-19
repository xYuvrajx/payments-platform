import styles from "./Logo.module.css";

// Two arrows going opposite ways: every payment is money out of one wallet and into another
export default function Logo({ onBrand = false }: { onBrand?: boolean }) {
  return (
    <span className={styles.logo}>
      <svg className={styles.mark} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={onBrand ? "#ffffff" : "#1f4fd1"} />
        <path
          d="M9 12h13M18 8l4 4-4 4M23 20H10M14 16l-4 4 4 4"
          fill="none"
          stroke={onBrand ? "#1f4fd1" : "#ffffff"}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      payments-platform
    </span>
  );
}
