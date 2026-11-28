import type { ReactNode } from "react";

export function JsonView({ value }: { value: unknown }) {
  return (
    <pre className="overflow-auto rounded-[12px] border border-line bg-[#fbfaff] p-3 text-xs leading-relaxed text-ink">
      <code>{colorize(formatJson(value))}</code>
    </pre>
  );
}

export function formatJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? "null";
  } catch {
    return "Unable to display this value";
  }
}

function colorize(source: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /"(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:]|\s+/g;
  let match: RegExpExecArray | null;
  let index = 0;
  let key = 0;
  while ((match = pattern.exec(source)) !== null) {
    if (match.index > index) {
      nodes.push(source.slice(index, match.index));
    }
    const token = match[0];
    const next = /^\s*:/.test(source.slice(pattern.lastIndex));
    if (token.startsWith('"') && next) {
      nodes.push(
        <span key={key} className="text-brand">
          {token}
        </span>,
      );
    } else if (token.startsWith('"')) {
      nodes.push(
        <span key={key} className="text-emerald-700">
          {token}
        </span>,
      );
    } else if (token === "true" || token === "false" || token === "null") {
      nodes.push(
        <span key={key} className="text-brand-2">
          {token}
        </span>,
      );
    } else if (/^-?\d/.test(token)) {
      nodes.push(
        <span key={key} className="text-amber-700">
          {token}
        </span>,
      );
    } else {
      nodes.push(token);
    }
    key += 1;
    index = pattern.lastIndex;
  }
  if (index < source.length) {
    nodes.push(source.slice(index));
  }
  return nodes;
}
