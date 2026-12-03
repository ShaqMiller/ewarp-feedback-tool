import { api } from "@/lib/api";
import { GROUP_LABELS, type Id, type ResponseListItem, type Sentiment } from "@/lib/api/types";
import { parseFeatureQuery } from "@/components/features/query";
import { parseResponseQuery } from "@/components/responses/query";
import { byPerson } from "@/lib/people";
import type { Cell } from "@/lib/csv";

// What each Export button downloads. Every dataset is a plain table: a header row and one row per item.
// The route at /projects/:projectId/export/:dataset turns it into a CSV (admins only).

export type Table = { name: string; header: string[]; rows: Cell[][] };
type Params = URLSearchParams;
type Ctx = { projectId: Id; params: Params; origin: string };

const KIND: Record<Sentiment, string> = { like: "Like", dislike: "Dislike", want: "Want" };
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "");
const pct = (n: number) => Math.round(n * 100);
const round = (n: number, places = 2) => Math.round(n * 10 ** places) / 10 ** places;
const record = (params: Params) => Object.fromEntries(params);

// Every page of a response list (the API pages at 500).
async function allResponses(projectId: Id, params: Params, vendorId?: Id): Promise<ResponseListItem[]> {
  const q = parseResponseQuery(record(params));
  const items: ResponseListItem[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await api.listResponses(projectId, {
      group: q.group,
      vendorId: vendorId ?? q.vendor,
      surveyId: q.survey,
      status: q.status,
      q: q.q || undefined,
      sort: q.sort,
      includeExcluded: true, // exported with a "Counted in analysis" column instead of left out
      limit: 500,
      offset,
    });
    items.push(...page.items);
    if (page.items.length < 500 || items.length >= page.total) return items;
  }
}

// Runs fn over items, a few at a time, keeping their order.
async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

// One row per response, with every other survey answer as its own column (in the order questions first appear).
async function responses({ projectId, params, origin }: Ctx, vendorId?: Id): Promise<Table> {
  const list = await allResponses(projectId, params, vendorId);
  const details = await mapLimited(list, 8, (r) =>
    api.getResponse(projectId, r.id, { includeExcluded: true }).catch(() => null),
  );

  const questions: string[] = [];
  const answers = details.map((d) => {
    const byQuestion = new Map<string, string>();
    const sections =
      d?.sections ?? (d?.answers?.length ? [{ title: null, answers: d.answers.map((a) => ({ question: a.question, values: [a.answer] })) }] : []);
    for (const section of sections) {
      for (const a of section.answers) {
        const column = section.title ? `${section.title} › ${a.question}` : a.question;
        if (!questions.includes(column)) questions.push(column);
        byQuestion.set(column, a.values.join("; "));
      }
    }
    return byQuestion;
  });

  const featuresBy = (r: ResponseListItem, kind: Sentiment) =>
    r.mentions.filter((m) => m.kind === kind).map((m) => m.feature.name).join("; ");

  return {
    name: vendorId ? "vendor-responses" : "responses",
    header: [
      "Submitted",
      "Name",
      "Role",
      "Vendor",
      "Survey",
      "Likes",
      "Dislikes",
      "Wants",
      "Features liked",
      "Features disliked",
      "Features wanted",
      "Read by AI",
      "Counted in analysis",
      "Exclusion reason",
      ...questions,
      "Link",
    ],
    rows: list.map((r, i) => [
      day(r.submittedAt),
      r.respondentName ?? "",
      GROUP_LABELS[r.group],
      r.vendor.name,
      details[i]?.survey.name ?? "",
      r.likes,
      r.dislikes,
      r.wants,
      featuresBy(r, "like"),
      featuresBy(r, "dislike"),
      featuresBy(r, "want"),
      r.analyzed,
      r.includedInAnalysis,
      r.exclusionReason ?? "",
      ...questions.map((q) => answers[i].get(q) ?? ""),
      `${origin}/projects/${projectId}/responses/${r.id}`,
    ]),
  };
}

// The Features list as filtered on the page, with who offers each one.
async function features({ projectId, params }: Ctx): Promise<Table> {
  const q = parseFeatureQuery(record(params));
  const [list, vendors] = await Promise.all([
    api.listFeatures(projectId, { view: q.view, q: q.q || undefined, sort: q.sort }),
    api.listVendors(projectId, { sort: "name" }),
  ]);
  const names = new Map(vendors.items.map((v) => [v.id, v.name]));
  const coverage = { all: "Every vendor", some: "Some vendors", none: "No vendor (gap)" };
  return {
    name: q.view === "all" ? "features" : `features-${q.view}`,
    header: ["Feature", "Added by", "Wants", "Likes", "Dislikes", "Mentions", "Coverage", "Offered by", "Score weight"],
    rows: list.items.map((f) => [
      f.name,
      f.source === "manual" ? "Admin" : "AI from surveys",
      f.sentiment.want,
      f.sentiment.like,
      f.sentiment.dislike,
      f.mentions,
      coverage[f.coverage],
      f.vendorIds.map((id) => names.get(id) ?? id).join("; "),
      f.weight,
    ]),
  };
}

// Everything said about one feature: survey responses that mention it, then entries admins added by hand.
async function featureFeedback({ projectId, params, origin }: Ctx): Promise<Table> {
  const featureId = params.get("feature") ?? "";
  const [feature, responses, manual] = await Promise.all([
    api.getFeature(projectId, featureId),
    api.listFeatureResponses(projectId, featureId, { limit: 10000 }),
    api.listFeatureFeedback(projectId, featureId),
  ]);
  return {
    name: `feature-${feature.name}`,
    header: ["Feature", "Source", "How", "Date", "Role", "Vendor", "Likes", "Dislikes", "Wants", "Admin note", "Added by", "Link"],
    rows: [
      ...responses.items.map((r) => [
        feature.name,
        "Survey",
        r.kinds.map((k) => KIND[k]).join("; "),
        day(r.submittedAt),
        GROUP_LABELS[r.group],
        r.vendor.name,
        r.likes,
        r.dislikes,
        r.wants,
        "",
        "",
        `${origin}/projects/${projectId}/responses/${r.id}`,
      ]),
      ...manual.items.map((e) => [
        feature.name,
        "Admin",
        KIND[e.kind],
        day(e.createdAt),
        GROUP_LABELS[e.group],
        e.vendor?.name ?? "",
        "",
        "",
        "",
        e.note,
        e.createdBy?.name ?? "",
        "",
      ]),
    ],
  };
}

// Each vendor's stance on one feature.
async function featureVendors({ projectId, params }: Ctx): Promise<Table> {
  const featureId = params.get("feature") ?? "";
  const [feature, vendors] = await Promise.all([
    api.getFeature(projectId, featureId),
    api.listFeatureVendors(projectId, featureId),
  ]);
  return {
    name: `feature-${feature.name}-vendors`,
    header: ["Feature", "Vendor", "Offers it", "Likes", "Dislikes", "Wants"],
    rows: vendors.items.map((v) => [feature.name, v.vendor.name, v.offers, v.sentiment.like, v.sentiment.dislike, v.sentiment.want]),
  };
}

// The Vendors ranking with the numbers behind each score.
async function vendors({ projectId }: Ctx): Promise<Table> {
  const [list, scores] = await Promise.all([api.listVendors(projectId, { sort: "score" }), api.getScores(projectId)]);
  const byId = new Map(scores.items.map((s) => [s.vendor.id, s]));
  return {
    name: "vendors",
    header: [
      "Rank",
      "Vendor",
      "Score (0-100)",
      "Requests met %",
      "Satisfaction (-1 to 1)",
      "Responses",
      "Requests met",
      "Requests total",
      "Features offered",
      "Only vendor offering",
      "Likes",
      "Dislikes",
      "Wants",
    ],
    rows: list.items.map((v, i) => {
      const s = byId.get(v.id);
      return [
        i + 1,
        v.name,
        v.score,
        s ? pct(s.coverage) : "",
        s ? round(s.satisfaction) : "",
        v.responseCount,
        v.requestsMet,
        v.requestsTotal,
        v.featureCount,
        v.exclusiveCount,
        v.sentiment.like,
        v.sentiment.dislike,
        v.sentiment.want,
      ];
    }),
  };
}

// Feature × vendor grid: which vendor offers which feature, next to how much people want it.
async function matrix({ projectId }: Ctx): Promise<Table> {
  const [list, vendorList] = await Promise.all([
    api.listFeatures(projectId, { sort: "mentions" }),
    api.listVendors(projectId, { sort: "score" }),
  ]);
  const vendorItems = vendorList.items;
  return {
    name: "feature-vendor-matrix",
    header: ["Feature", "Wants", "Likes", "Dislikes", "Offered by (count)", ...vendorItems.map((v) => v.name)],
    rows: list.items.map((f) => [
      f.name,
      f.sentiment.want,
      f.sentiment.like,
      f.sentiment.dislike,
      f.vendorIds.length,
      ...vendorItems.map((v) => (f.vendorIds.includes(v.id) ? "Yes" : "")),
    ]),
  };
}

// How one vendor's score adds up, feature by feature.
async function vendorScore({ projectId, params }: Ctx): Promise<Table> {
  const vendorId = params.get("vendor") ?? "";
  const [vendor, scores] = await Promise.all([api.getVendor(projectId, vendorId), api.getScores(projectId)]);
  const s = scores.items.find((x) => x.vendor.id === vendorId);
  return {
    name: `vendor-${vendor.name}-score`,
    header: ["Vendor", "Feature", "Offers it", "Demand (weighted wants)", "Feature weight", "Likes", "Dislikes", "Points added"],
    rows: (s?.breakdown ?? []).map((b) => [
      vendor.name,
      b.feature.name,
      b.offers,
      round(b.demand),
      b.weight,
      b.likes,
      b.dislikes,
      round(b.contribution),
    ]),
  };
}

// Settings › Submitted: one row per person.
async function submitted(ctx: Ctx): Promise<Table> {
  const people = byPerson(await allResponses(ctx.projectId, new URLSearchParams()));
  return {
    name: "submitted",
    header: ["Name", "Roles", "Responses", "Vendors", "First submitted", "Last submitted"],
    rows: people.map((p) => {
      const dates = p.responses.map((r) => r.submittedAt).sort();
      return [
        p.name ?? "No name given",
        p.roles.join("; "),
        p.responses.length,
        [...new Set(p.responses.map((r) => r.vendor.name))].join("; "),
        day(dates[0]),
        day(dates.at(-1)),
      ];
    }),
  };
}

export const DATASETS = {
  responses: (ctx: Ctx) => responses(ctx),
  "vendor-responses": (ctx: Ctx) => responses(ctx, ctx.params.get("vendor") ?? ""),
  features,
  "feature-feedback": featureFeedback,
  "feature-vendors": featureVendors,
  vendors,
  matrix,
  "vendor-score": vendorScore,
  submitted,
} satisfies Record<string, (ctx: Ctx) => Promise<Table>>;

export type Dataset = keyof typeof DATASETS;
