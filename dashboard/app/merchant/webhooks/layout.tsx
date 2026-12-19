import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Webhooks",
};

export default function WebhooksLayout({ children }: LayoutProps<"/merchant/webhooks">) {
  return children;
}
