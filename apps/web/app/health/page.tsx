import { serviceName } from "@flowlet/shared";

export default function HealthPage() {
  return (
    <main>
      <h1>Flowlet web</h1>
      <p>status: ok</p>
      <p>service: {serviceName}</p>
    </main>
  );
}
