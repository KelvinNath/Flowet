import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata = {
  title: "Flowlet",
  description: "Flowlet webhook automation",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header>
          <nav>
            <Link href="/flows">Flowlet</Link>
            <Link href="/flows">Flows</Link>
            <Link href="/flows/new">New flow</Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
