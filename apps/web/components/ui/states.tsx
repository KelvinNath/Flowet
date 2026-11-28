import type { ReactNode } from "react";
import { Button } from "./button";

export function LoadingState({ label }: { label: string }) {
  return (
    <p role="status" className="rounded-[12px] border border-line bg-white px-4 py-3 text-sm text-muted shadow-sm">
      {label}
    </p>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 shadow-sm">
      <p className="text-sm text-red-700">{message}</p>
      {onRetry ? (
        <Button variant="secondary" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[12px] border border-dashed border-line bg-white px-4 py-8 text-center text-sm text-muted">
      {children}
    </p>
  );
}
