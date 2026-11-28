export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string;
  tabs: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-[12px] border border-line bg-white p-1 shadow-sm">
      {tabs.map((tab) => {
        const selected = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={
              selected
                ? "rounded-[10px] bg-gradient-to-r from-brand to-brand-2 px-3 py-1.5 text-sm font-medium text-white"
                : "rounded-[10px] px-3 py-1.5 text-sm font-medium text-muted hover:text-ink"
            }
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
