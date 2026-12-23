import type { Metadata } from "next";
import AppShell, { type NavItem } from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import { hasAssistant } from "@/lib/assistant";

// with a plain string, child pages lose the title suffix
export const metadata: Metadata = {
  title: { default: "Overview", template: "%s · payments-by-yuvraj" },
};

const NAV: NavItem[] = [
  { href: "/merchant", label: "Overview", icon: "overview" },
  { href: "/merchant/payments", label: "Payments", icon: "payments" },
  { href: "/merchant/request", label: "Request a payment", shortLabel: "Request", icon: "receive" },
  { href: "/merchant/api-keys", label: "API keys", shortLabel: "Keys", icon: "key" },
  { href: "/merchant/webhooks", label: "Webhooks", icon: "webhook" },
];

export default function MerchantLayout({ children }: LayoutProps<"/merchant">) {
  return (
    <AuthGuard role="MERCHANT">
      <AppShell nav={NAV} assistant={hasAssistant}>{children}</AppShell>
    </AuthGuard>
  );
}
