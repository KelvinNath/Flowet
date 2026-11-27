import Link from "next/link";

export default function HomePage() {
  return (
    <main>
      <h1>Flowlet</h1>
      <p>Webhook flows, run history, and test events.</p>
      <p>
        <Link href="/flows">Open flows</Link>
      </p>
      <p>
        <Link href="/health">Health check</Link>
      </p>
    </main>
  );
}
