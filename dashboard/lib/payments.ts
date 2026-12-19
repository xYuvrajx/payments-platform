import type { Tone } from "@/components/Badge";
import type { PaymentRequest } from "./types";

// A request still waiting after its expiry time is expired, even before the expiry job marks it
export function isWaiting(payment: PaymentRequest) {
  return payment.status === "PENDING" && new Date(payment.expiresAt).getTime() > Date.now();
}

export function paymentStatus(payment: PaymentRequest): { label: string; tone: Tone } {
  if (isWaiting(payment)) return { label: "Waiting", tone: "pending" };
  if (payment.status === "APPROVED" && payment.refundedPaise > 0) return { label: "Partly refunded", tone: "info" };
  if (payment.status === "APPROVED") return { label: "Paid", tone: "in" };
  if (payment.status === "REFUNDED") return { label: "Refunded", tone: "info" };
  if (payment.status === "DECLINED") return { label: "Declined", tone: "muted" };
  return { label: "Expired", tone: "muted" };
}

// Only called after the page has loaded in the browser, where window exists
export function payLink(token: string) {
  return `${window.location.origin}/pay/${token}`;
}
