import AppShell, { type NavItem } from "@/components/AppShell";
import AuthGuard from "@/components/AuthGuard";
import { hasAssistant } from "@/lib/assistant";

const NAV: NavItem[] = [
  { href: "/home", label: "Home", icon: "home" },
  { href: "/send", label: "Send money", shortLabel: "Send", icon: "send" },
  { href: "/add-money", label: "Add money", icon: "plus" },
  { href: "/passbook", label: "Passbook", icon: "list" },
];

export default function CustomerLayout({ children }: LayoutProps<"/">) {
  return (
    <AuthGuard role="CUSTOMER">
      <AppShell nav={NAV} assistant={hasAssistant}>{children}</AppShell>
    </AuthGuard>
  );
}
