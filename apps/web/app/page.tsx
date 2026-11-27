import Link from "next/link";

export default function HomePage() {
  return (
    <main>
      <h1>Flowlet</h1>
      <p>Web app is running.</p>
      <p>
        <Link href="/health">Health check</Link>
      </p>
    </main>
  );
}
