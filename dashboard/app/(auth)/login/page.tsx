import type { Metadata } from "next";
import AuthPage from "../AuthPage";

export const metadata: Metadata = {
  title: "Log in",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, expired } = await searchParams;
  return <AuthPage mode="login" wanted={next} expired={expired !== undefined} />;
}
