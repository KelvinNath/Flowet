import { serviceName } from "@flowlet/shared";

export default function HealthPage() {
  return (
    <main>
      <section className="rounded-[14px] border border-line bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight">Flowlet web</h1>
        <p className="mt-2 text-sm text-muted">status: ok</p>
        <p className="text-sm text-muted">service: {serviceName}</p>
      </section>
    </main>
  );
}
