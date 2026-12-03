import { GROUP_LABELS, type ResponseListItem } from "@/lib/api/types";

// Everyone who submitted, for Settings › Submitted and its export.
export type Person = {
  key: string;
  name: string | null; // null: the form had no name for these responses
  roles: string[];
  responses: ResponseListItem[]; // in the order given (the page asks for newest first)
};

// One row per person (names matched ignoring case and spacing), A to Z, with each role they answered as.
export function byPerson(responses: ResponseListItem[]): Person[] {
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
