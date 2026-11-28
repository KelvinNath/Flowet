"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppSidebar open={open} onNavigate={() => setOpen(false)} />
      {open ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-ink/30 md:hidden"
          onClick={() => setOpen(false)}
        />
      ) : null}
      <div className="md:pl-60">
        <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white/95 px-4 py-3 md:hidden">
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-line bg-white text-ink"
            aria-expanded={open}
            aria-label="Open navigation"
            onClick={() => setOpen(true)}
          >
            <Icon name="menu" />
          </button>
          <Link href="/flows" className="text-sm font-semibold text-ink">
            Flowlet
          </Link>
        </div>
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">{children}</div>
      </div>
    </div>
  );
}

function AppSidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const pathname = usePathname();
  const flowsActive = pathname === "/flows" || (pathname.startsWith("/flows/") && pathname !== "/flows/new");
  const newActive = pathname === "/flows/new";

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-line bg-white ${
        open ? "translate-x-0" : "-translate-x-full"
      } md:translate-x-0`}
    >
      <div className="flex items-center justify-between px-4 py-5">
        <Link href="/flows" className="flex items-center gap-2.5" onClick={onNavigate}>
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-brand to-brand-2 text-white">
            <Icon name="flow" className="h-4 w-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight">Flowlet</span>
        </Link>
        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-muted md:hidden"
          aria-label="Close navigation"
          onClick={onNavigate}
        >
          <Icon name="close" />
        </button>
      </div>
      <nav className="flex flex-1 flex-col gap-1 px-3">
        <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted">Workspace</p>
        <SidebarLink href="/flows" active={flowsActive} onNavigate={onNavigate} icon="flow">
          Flows
        </SidebarLink>
        <SidebarLink href="/flows/new" active={newActive} onNavigate={onNavigate} icon="plus">
          New flow
        </SidebarLink>
      </nav>
    </aside>
  );
}

function SidebarLink({
  href,
  active,
  onNavigate,
  icon,
  children,
}: {
  href: string;
  active: boolean;
  onNavigate: () => void;
  icon: IconName;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={
        active
          ? "flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-brand/10 to-brand-2/10 px-3 py-2 text-sm font-medium text-brand"
          : "flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm font-medium text-muted hover:bg-canvas hover:text-ink"
      }
    >
      <Icon name={icon} />
      {children}
    </Link>
  );
}
