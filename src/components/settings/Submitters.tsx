"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { GROUP_LABELS, type ResponseListItem } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/primitives";

type Person = {
  key: string;
  name: string | null; // null: the form had no name for these responses
  roles: string[];
  responses: ResponseListItem[]; // newest first
};

const inputClass =
  "h-[34px] w-full min-w-0 rounded-[7px] border border-line bg-surface px-2.5 text-[13px] placeholder:text-faint sm:max-w-xs";

// One row per person (names matched ignoring case and spacing), A to Z, with each platform they answered for.
function byPerson(responses: ResponseListItem[]): Person[] {
  const people = new Map<string, Person>();
  for (const r of responses) {
    const name = r.respondentName?.trim() || null;
    const key = name ? name.toLowerCase().replace(/\s+/g, " ") : "";
    const person = people.get(key) ?? { key, name, roles: [], responses: [] };
    const role = GROUP_LABELS[r.group];
    if (!person.roles.includes(role)) person.roles.push(role);
    person.responses.push(r);
    people.set(key, person);
  }
  return [...people.values()].sort((a, b) =>
    a.name === null ? 1 : b.name === null ? -1 : a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

export function Submitters({ projectId, responses }: { projectId: string; responses: ResponseListItem[] }) {
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const people = useMemo(() => byPerson(responses), [responses]);
  const named = people.filter((p) => p.name !== null);
  const term = query.trim().toLowerCase();
  const shown = term ? people.filter((p) => p.name?.toLowerCase().includes(term)) : people;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(named.map((p) => p.name).join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="rounded-[10px] border border-line bg-surface">
      <header className="flex flex-col gap-3 border-b border-line px-4 py-3.5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-[13.5px] font-semibold">Who has submitted</h2>
          <p className="text-xs text-muted">
            {named.length} {named.length === 1 ? "person" : "people"} · {responses.length}{" "}
            {responses.length === 1 ? "response" : "responses"}. Compare with your list to see who hasn&apos;t yet. Only
            admins can see names.
          </p>
        </div>
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="submitters-search">
            Search names
          </label>
          <input
            id="submitters-search"
            type="search"
            placeholder="Search names"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className={inputClass}
          />
          <Button variant="secondary" onClick={copy} disabled={named.length === 0}>
            {copied ? "Copied" : "Copy names"}
          </Button>
        </div>
      </header>

      {shown.length === 0 ? (
        <EmptyState title={term ? "No one by that name" : "No responses yet"}>
          {term ? "Check the spelling, or they may not have submitted yet." : "Names show here as surveys come in."}
        </EmptyState>
      ) : (
        <ul>
          {shown.map((p) => (
            <li key={p.key} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-line px-4 py-3 last:border-b-0">
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] font-semibold">{p.name ?? <span className="font-normal text-muted">No name given</span>}</p>
                <p className="text-xs text-muted">{p.roles.join(", ")}</p>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                {p.responses.map((r) => (
                  <Link key={r.id} href={`/projects/${projectId}/responses/${r.id}`} className="rounded text-muted hover:text-ink hover:underline">
                    {r.vendor.name} · {formatDate(r.submittedAt)}
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
