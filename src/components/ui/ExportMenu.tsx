"use client";

import { cn } from "@/lib/format";
import { ChevronDownIcon, DownloadIcon } from "@/components/ui/icons";
import { usePopover } from "@/components/ui/usePopover";

export type ExportOption = { label: string; hint?: string; href: string };

const buttonClass =
  "inline-flex h-[32px] shrink-0 items-center gap-1.5 rounded-[7px] border border-line bg-surface px-3 text-[12.5px] font-medium text-ink transition-colors hover:bg-chip";

// Admins' "Export" button: a CSV download of the page's data. With more than one option it opens a short menu.
// Plain <a download> links, so the browser saves the file without leaving the page.
export function ExportMenu({ options }: { options: ExportOption[] }) {
  const { open, toggle, close, rootRef, triggerRef } = usePopover();

  if (options.length === 1) {
    return (
      <a href={options[0].href} download className={buttonClass} title={options[0].hint}>
        <DownloadIcon className="size-3.5 text-muted" />
        Export CSV
      </a>
    );
  }

  return (
    <div ref={rootRef} className="relative">
      <button ref={triggerRef} type="button" onClick={toggle} aria-expanded={open} aria-haspopup="true" className={buttonClass}>
        <DownloadIcon className="size-3.5 text-muted" />
        Export
        <ChevronDownIcon className={cn("size-3.5 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ul className="absolute right-0 z-30 mt-1.5 w-[min(18rem,calc(100vw-2rem))] rounded-[10px] border border-line bg-surface p-1 shadow-lg">
          {options.map((o) => (
            <li key={o.href}>
              <a href={o.href} download onClick={close} className="block rounded-md px-2.5 py-2 hover:bg-chip">
                <span className="block text-[12.5px] font-medium text-ink">{o.label}</span>
                {o.hint && <span className="block text-xs text-muted">{o.hint}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

