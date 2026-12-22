import type { Metadata } from "next";
import AuthPage from "../AuthPage";

export const metadata: Metadata = {
  title: "Log in",
};

export default function LoginPage() {
  return <AuthPage mode="login" />;
}
