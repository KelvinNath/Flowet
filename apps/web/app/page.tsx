import Link from "next/link";
import { buttonClass } from "../components/ui/button";

export default function HomePage() {
  return (
    <main>
      <section className="rounded-[14px] border border-line bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight">Flowlet</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">Webhook flows, run history, and test events.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link className={buttonClass("primary")} href="/flows">
            Open flows
          </Link>
          <Link className={buttonClass("secondary")} href="/health">
            Health check
          </Link>
        </div>
      </section>
    </main>
  );
}
