import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "API keys",
};

export default function ApiKeysLayout({ children }: LayoutProps<"/merchant/api-keys">) {
  return children;
}
