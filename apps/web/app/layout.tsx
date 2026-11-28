import type { ReactNode } from "react";
import { AppShell } from "../components/ui/app-sidebar";
import "./globals.css";

export const metadata = {
  title: "Flowlet",
  description: "Flowlet webhook automation",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
