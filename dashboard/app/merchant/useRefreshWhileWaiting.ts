import { useEffect } from "react";
import { isWaiting } from "@/lib/payments";
import type { PaymentRequest } from "@/lib/types";

export function useRefreshWhileWaiting(payments: PaymentRequest[] | null | undefined, refresh: () => void) {
  const waiting = payments?.some(isWaiting) ?? false;
  useEffect(() => {
    if (!waiting) return;
    const refreshIfVisible = () => {
      if (!document.hidden) refresh();
    };
    const timer = setInterval(refreshIfVisible, 10_000);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [waiting, refresh]);
}
