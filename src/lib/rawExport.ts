import { api } from "@/lib/api";
import type { Id, ResponseListItem, Sentiment, SurveySubmission } from "@/lib/api/types";
import { toCsv } from "@/lib/csv";

// Settings › Export data: each response's survey answers exactly as the form sent them, on their own or with the
// features AI found in them. One row per response in this project, including ones excluded from analysis.

export type Include = "survey" | "features";
export type Format = "csv" | "json";

async function allResponses(projectId: Id) {
  const items: ResponseListItem[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await api.listResponses(projectId, { includeExcluded: true, sort: "oldest", limit: 500, offset });
    items.push(...page.items);
    if (page.items.length < 500 || items.length >= page.total) return items;
  }
}

// Sections become "Section › Question" columns; multi-select answers are joined.
function flatten(answers: object, prefix = "", out = new Map<string, string>()) {
  for (const [question, value] of Object.entries(answers)) {
    const column = prefix + question.trim();
    if (value && typeof value === "object" && !Array.isArray(value)) flatten(value, `${column} › `, out);
    else out.set(column, Array.isArray(value) ? value.join("; ") : String(value ?? ""));
  }
  return out;
}

export async function rawExport(projectId: Id, include: Include, format: Format) {
  const [responses, submissions] = await Promise.all([allResponses(projectId), api.listSubmissions()]);
  // The submissions route covers every project, so only this project's responses pick from it.
  const byResponse = new Map<string, SurveySubmission>(submissions.map((s) => [`rsp_${s.id}`, s]));
  const rows = responses.map((r) => {
    const s = byResponse.get(r.id);
    return {
      response: r,
      id: r.id,
      form: s?.form ?? "",
      submittedAt: s?.submittedAt ?? r.submittedAt,
      // A response with no saved submission still exports what it holds.
      answers: s?.answers ?? { Likes: r.likes, Dislikes: r.dislikes, Wants: r.wants },
    };
  });

  if (format === "json") {
    const items = rows.map(({ response: r, ...row }) =>
      include === "survey"
        ? row
        : {
            ...row,
            vendor: r.vendor.name,
            features: r.mentions.map((m) => ({ name: m.feature.name, kind: m.kind })),
            readByAi: r.analyzed,
            countedInAnalysis: r.includedInAnalysis,
          },
    );
    return JSON.stringify(items, null, 2);
  }

  const flat = rows.map((row) => flatten(row.answers));
  const questions = [...new Set(flat.flatMap((answers) => [...answers.keys()]))];
  const named = (r: ResponseListItem, kind: Sentiment) =>
    r.mentions.filter((m) => m.kind === kind).map((m) => m.feature.name).join("; ");
  const extra =
    include === "features"
      ? ["Vendor", "Features liked", "Features disliked", "Features wanted", "Read by AI", "Counted in analysis"]
      : [];
  return toCsv(
    ["Response ID", "Form", "Submitted", ...extra, ...questions],
    rows.map(({ response: r, id, form, submittedAt }, i) => [
      id,
      form,
      submittedAt,
      ...(include === "features"
        ? [r.vendor.name, named(r, "like"), named(r, "dislike"), named(r, "want"), r.analyzed, r.includedInAnalysis]
        : []),
      ...questions.map((q) => flat[i].get(q) ?? ""),
    ]),
  );
}
