import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Add money",
};

export default function AddMoneyLayout({ children }: LayoutProps<"/add-money">) {
  return children;
}
