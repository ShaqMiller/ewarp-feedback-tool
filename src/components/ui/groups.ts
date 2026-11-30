import { GROUPS, type Group } from "@/lib/api/types";

// One colour per respondent group (tokens in globals.css), for dots, chart bars and the "who responded" strip.
export const GROUP_BG: Record<Group, string> = {
  pm: "bg-group-pm",
  congo: "bg-group-congo",
  acquisition: "bg-group-acquisition",
  data_cell: "bg-group-data-cell",
  comops: "bg-group-comops",
  wit: "bg-group-wit",
  pa: "bg-group-pa",
  pd: "bg-group-pd",
  sponsor: "bg-group-sponsor",
  other: "bg-group-other",
};

// Short names where space is tight (map nodes, chart labels).
export const GROUP_SHORT: Record<Group, string> = {
  pm: "PM",
  congo: "CONGO",
  acquisition: "Acquisitions",
  data_cell: "Data Cell",
  comops: "CommOps",
  wit: "WIT",
  pa: "PA",
  pd: "PD",
  sponsor: "Sponsor",
  other: "Other",
};

export const countOf = (counts: Partial<Record<Group, number>> | undefined, g: Group) => counts?.[g] ?? 0;

// The groups worth a filter chip or legend entry: those with responses, plus the one picked (so it can be cleared).
export function groupsWithData(counts: Partial<Record<Group, number>> | undefined, picked?: Group) {
  return GROUPS.filter((g) => countOf(counts, g) > 0 || g === picked);
}

export const isGroup = (v: unknown): v is Group => GROUPS.includes(v as Group);
