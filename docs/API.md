# eWARP API contract

The front end is finished against demo data. This document says what the backend needs to provide so the UI can switch to real data. It covers the routes, what each request looks like, and the exact JSON each one must return. How you build it (language, database, AI pipeline) is up to you.

## Start here

| What | Where | Use it to |
|---|---|---|
| **The contract** | [`docs/openapi.yaml`](openapi.yaml) | Every route, parameter and response schema. Open it in [Swagger Editor](https://editor.swagger.io) or import it into Postman. Most frameworks can generate server stubs or validators from it. |
| **Live examples** | `npm run dev`, then `http://localhost:3000/api/v1/...` | Call any route and see the exact response the UI expects, using the demo data. For example: `curl http://localhost:3000/api/v1/projects/prj_1/summary` |
| **Your test** | `EWARP_EMAIL=… EWARP_PASSWORD=… npm run check:api -- https://your-api/api/v1` | Signs in as that admin, calls every route on your server, validates every response against the contract, and checks 401s, 403s and 404s. It exits non-zero on failure, so it can run in CI. Set `EWARP_VIEWER_EMAIL` / `EWARP_VIEWER_PASSWORD` too to check that viewers can't write. |
| **This guide** | below | What each number means and how it's calculated, plus examples. |

When your API passes `check:api`, point the front end at it:

```bash
FEEDBACK_API_URL=https://your-api/api/v1     # required
```

The front end calls the API **from its server**, never from the browser. You don't need CORS.

## Sign-in and roles

People sign in with email and password. `POST /auth/login` returns a token; the front end keeps it in an httpOnly cookie and sends it as `Authorization: Bearer <token>` on every other call, so **every request is made as the signed-in user**.

| Role | Can |
|---|---|
| `admin` | Everything: read every page, add/edit/delete vendors and manual features, add manual feedback, set weights, manage users. |
| `viewer` | Read every page. Any write, and `GET /users`, is `403`. |

- No token, an expired token or a deleted user: `401` (`unauthorized`). The UI sends the person to the login page.
- A viewer calling an admin route: `403` (`forbidden`). The UI hides those buttons, so this is a backstop.
- Check the role on **every request** from your user table, not only from the token, so a role change or removal takes effect immediately.
- Store salted password hashes only. Rate-limit `/auth/login`.
- Admins add everyone in **Settings → Users**. (The first admin was created once by a temporary first-sign-in rule, since removed.)

## Route index

There are 44 routes: 28 reads (`GET`) and 16 writes. Writes are admin only. Paths are relative to the base URL (e.g. `https://your-api/api/v1`). "Filters" means the route accepts `from`, `to` and `group` (see Conventions).

| Route | Query params | Returns | Used by |
|---|---|---|---|
| **`POST`** `/auth/login` | body `{ email, password }` | `Session` (no token needed) | Login page |
| `/me` | | `CurrentUser` | Sidebar user badge, which buttons to show |
| `/users` | | `{ items: User[], total }` (admin) | Settings → Users |
| **`POST`** `/users` | body `{ email, name, password, role }` | `201` `User` | Settings → Users |
| **`PATCH`** `/users/:userId` | body `{ name?, role?, password? }` | `200` `User` | Settings → Users |
| **`DELETE`** `/users/:userId` | | `204` | Settings → Users |
| `/projects` | | `{ items: ProjectListItem[], total }` | Project switcher, All projects |
| `/projects/:projectId` | | `Project` | Every project page |
| `/projects/:projectId/summary` | filters | `ProjectSummary` | Dashboard KPIs |
| `/projects/:projectId/analytics/responses-by-week` | `weeks`, filters | `{ weeks: [...] }` | Dashboard chart |
| `/projects/:projectId/analytics/coverage` | | `{ all, some, none, total }` | Dashboard donut |
| `/projects/:projectId/features` | `view`, `q`, `sort`, `limit`, filters | `{ items, total, facets }` | Dashboard, Features page |
| **`POST`** `/projects/:projectId/features` | body `{ name, vendorIds?, feedback? }` | `201` `Feature` | Features → Add feature |
| `/projects/:projectId/features/:featureId` | | `Feature` | Feature page |
| **`PATCH`** `/projects/:projectId/features/:featureId` | body `{ name?, vendorIds? }` | `200` `Feature` | Feature page admin tools |
| **`DELETE`** `/projects/:projectId/features/:featureId` | | `204` (manual features only) | Feature page admin tools |
| `/projects/:projectId/features/:featureId/feedback` | | `{ items: FeedbackEntry[], total }` | Feature page "Added by admins" |
| **`POST`** `/projects/:projectId/features/:featureId/feedback` | body `FeedbackInput` | `201` `FeedbackEntry` | Feature page "Added by admins" |
| **`DELETE`** `/projects/:projectId/features/:featureId/feedback/:entryId` | | `204` | Feature page "Added by admins" |
| `/projects/:projectId/features/:featureId/summary` | | `AiSummary` | Feature page |
| `/projects/:projectId/features/:featureId/responses` | `kind`, `limit`, filters | `{ items: FeatureResponse[], total }` | Feature page, Responses tab |
| `/projects/:projectId/features/:featureId/vendors` | | `{ items: FeatureVendor[], total }` | Feature page |
| `/projects/:projectId/features/:featureId/related` | `limit` | `{ items: RelatedFeature[], total }` | Feature page |
| `/projects/:projectId/vendors` | `sort`, `limit`, filters | `{ items: VendorListItem[], total }` | Dashboard, Vendors page, filters |
| `/projects/:projectId/vendors/:vendorId` | | `Vendor` | Vendor page |
| **`POST`** `/projects/:projectId/vendors` | body `{ name }` | `201` `Vendor` | Settings → Vendors |
| **`PATCH`** `/projects/:projectId/vendors/:vendorId` | body `{ name?, featureIds? }` | `200` `Vendor` | Settings → Vendors |
| **`DELETE`** `/projects/:projectId/vendors/:vendorId` | | `204` | Settings → Vendors |
| `/projects/:projectId/vendors/:vendorId/summary` | | `AiSummary` | Vendor page |
| `/projects/:projectId/vendors/:vendorId/requests` | filters | `{ items: VendorRequest[], total }` | Vendor page |
| `/projects/:projectId/vendors/:vendorId/features` | filters | `{ items: VendorFeature[], total }` | Vendor page |
| `/projects/:projectId/vendors/:vendorId/responses` | `limit`, filters | `{ items: ResponseWithMentions[], total }` | Vendor page, Responses tab |
| `/projects/:projectId/responses` | `vendorId`, `surveyId`, `includeExcluded`, `status`, `q`, `sort`, `limit`, `offset`, filters | `{ items, total, facets }` | Responses page |
| **`POST`** `/projects/:projectId/reset` | body `{ confirm }` | `200` `{ responses, features }` (admin) | Settings → Reset |
| **`POST`** `/projects/:projectId/responses/reread` | body `{ responseIds? }` | `202` `{ queued }` (admin) | "Reread with AI" on the response page and Surveys page |
| `/projects/:projectId/responses/:responseId` | `includeExcluded` | `ResponseDetail` | Response page |
| **`PATCH`** `/projects/:projectId/responses/:responseId` | body `{ includedInAnalysis, exclusionReason? }` | `200` `{ id, includedInAnalysis, exclusionReason, excludedAt, excludedBy }` (admin) | Response page → Analysis: exclude or count again |
| `/projects/:projectId/surveys` | | `{ items: Survey[], total }` | Surveys page |
| `/projects/:projectId/weights` | | `Weights` | Settings → Weights |
| **`PUT`** `/projects/:projectId/weights` | body `{ groups?, features? }` | `200` `Weights` | Settings → Weights |
| `/projects/:projectId/scores` | | `{ items: VendorScore[], total, mix }` | Vendor page "Score" |
| `/projects/:projectId/graph` | filters | `{ responses, features, vendors, links, manual }` | Relationship map |
| `/projects/:projectId/activity` | `limit` | `{ items: ActivityEvent[], total }` | Dashboard activity |

Sources for the exact shapes: the schema names refer to `components.schemas` in [`openapi.yaml`](openapi.yaml), and the same shapes appear as TypeScript in [`src/lib/api/types.ts`](../src/lib/api/types.ts). The demo implementation is [`src/lib/api/demo/handlers.ts`](../src/lib/api/demo/handlers.ts). It's the clearest reference for how each number is calculated.

## Conventions

| Topic | Rule |
|---|---|
| Base path | `/api/v1`. Every path below is relative to it. |
| Method | Reads are `GET`; writes are `POST`, `PATCH`, `PUT` and `DELETE` with JSON bodies (`Content-Type: application/json`). |
| Auth | `Authorization: Bearer <token>` on every route except `POST /auth/login`. See Sign-in and roles. |
| IDs | Opaque strings. The front end never parses them, so UUIDs, numeric strings or prefixed IDs (`ftr_5`) all work. |
| Scoping | Child IDs are always looked up inside their project. `/projects/A/features/X` returns **404** if feature X belongs to project B. |
| Dates | ISO 8601 in UTC (`2026-10-14T12:00:00.000Z`). Week starts are dates only (`2026-10-12`). |
| Lists | `{ "items": [...], "total": 17 }`. `total` counts all matches before `limit` is applied. |
| Errors | Non-2xx status with `{ "error": { "code": "not_found", "message": "Feature ftr_99 not found" } }`. Use `404` for unknown IDs and `400` (`bad_request`) for invalid query params. The front end shows its 404 page on `404` and a retryable error everywhere else. |
| Extra fields | Fine. The UI ignores fields it doesn't know. Missing or mistyped fields break it. |
| Empty values | Return empty lists, `0` counts and `null` where a schema allows it (e.g. `lastResponseAt`, summary `text`). Never omit a field. |
| Filters | `from`, `to` (inclusive ISO dates) and `group` (a respondent group, below) where an endpoint lists "Filters: yes". The UI doesn't send them yet, but it will once the date-range and group controls ship. |

## Data model

These are the tables the demo data is built from ([`demo/db.ts`](../src/lib/api/demo/db.ts)). The backend can store them however it likes, as long as the endpoints return the shapes below.

| Entity | Fields |
|---|---|
| `project` | `id, name, description, createdAt` |
| `survey` | `id, projectId, name, source, status, createdAt` (`source`: `google_forms`; `status`: `collecting` or `closed`) |
| `vendor` | `id, projectId, name` |
| `feature` | `id, projectId, name, createdAt, source, weight` (`source`: `survey` when AI first finds it in a response, `manual` when an admin adds it; `weight`: 0–10, default 1) |
| `offering` | `featureId, vendorId` (the vendor offers the feature) |
| `feedback entry` | `id, projectId, featureId, vendorId?, kind, group, note, createdBy, createdAt` (a like / dislike / want an admin entered by hand; `group` is a respondent group below) |
| `group weight` | `projectId, group, weight` (missing = 1) |
| `user` | `id, email, name, role, passwordHash, createdAt` |
| `response` | `id, projectId, surveyId, vendorId, group, likes, dislikes, wants, submittedAt, analyzedAt` (`analyzedAt` stays null until AI has read it) |
| `mention` | `id, responseId, featureId, kind` (`like`, `dislike` or `want`; one row per feature AI links to a response) |

## Metric definitions

| Term | Definition |
|---|---|
| Mention | One `mention` row **or one manual feedback entry**. Both count the same in every number below and in sentiment counts. Response lists only show survey responses. |
| Respondent group | Who said it, from the survey's "What is your primary role at DIU?": `pm` (Project Manager), `congo` (CONGO), `acquisition` (Acquisitions), `data_cell` (Data Cell), `comops` (CommOps), `wit` (WIT), `pa` (Portfolio Analyst), `pd` (Portfolio Director), plus `sponsor` (Sponsor's team, for feedback admins add) and `other` (a role we don't recognise). Every `group` field, filter and count uses these; each has a weight. Counts list every group, 0 when none. |
| Score | Per vendor, 0–100. See `GET /projects/:projectId/scores` below. |
| Request | A feature with at least one `want` mention. |
| Unmet request | A request that no vendor in the project offers. |
| Coverage | Per feature: `all` if every project vendor offers it, `none` if none do, otherwise `some`. |
| Requests met (vendor fit) | The number of the project's requests that this vendor offers. |
| This week | Responses submitted in the last 7 days. |

When filters are sent, responses (and therefore mentions, requests and counts) are filtered first. Feature and vendor totals are not filtered.

---

## Endpoints

### `GET /me`
Used by: the user badge in the sidebar, and every page that decides whether to show edit buttons.
```json
{ "id": "usr_1", "name": "Sam Rivera", "email": "sam@example.com", "role": "admin" }
```

### `GET /projects`
Used by: the project switcher and the All projects page.
```json
{
  "items": [
    { "id": "prj_1", "name": "Collaboration Platform Eval", "responseCount": 8, "lastResponseAt": "2026-10-14T12:00:00.000Z" },
    { "id": "prj_2", "name": "Field Data Capture", "responseCount": 0, "lastResponseAt": null }
  ],
  "total": 2
}
```

### `GET /projects/:projectId`
Used by: the sidebar counts, breadcrumbs and dashboard subtitle (on every project page). Returns 404 for an unknown project.
```json
{
  "id": "prj_1",
  "name": "Collaboration Platform Eval",
  "description": "Which collaboration platform best fits program teams.",
  "createdAt": "2026-09-15T12:00:00.000Z",
  "lastResponseAt": "2026-10-14T12:00:00.000Z",
  "counts": { "features": 17, "vendors": 3, "responses": 8, "surveys": 1 }
}
```

### `GET /projects/:projectId/summary`
Used by: Dashboard → the four KPI cards and the "AI analysis up to date" pill. Filters: yes.
```json
{
  "responses": { "total": 8, "thisWeek": 2 },
  "features": { "total": 17, "mentions": 19 },
  "requests": { "total": 8, "unmet": 5 },
  "sentiment": { "like": 8, "dislike": 3, "want": 8 },
  "analysis": { "processed": 8, "total": 8 }
}
```

### `GET /projects/:projectId/analytics/responses-by-week?weeks=6`
Used by: Dashboard → "Responses by week". Returns `weeks` buckets ending with the current week, oldest first, including empty weeks. Filters: yes.
```json
{
  "weeks": [
    { "weekStart": "2026-09-21", "counts": { "pm": 2, "congo": 0, "acquisition": 1, "data_cell": 0, "comops": 0, "wit": 0, "pa": 0, "pd": 0, "sponsor": 0, "other": 0 } },
    { "weekStart": "2026-09-28", "counts": { "pm": 0, "congo": 0, "acquisition": 0, "data_cell": 1, "comops": 1, "wit": 0, "pa": 0, "pd": 0, "sponsor": 0, "other": 0 } }
  ]
}
```

### `GET /projects/:projectId/analytics/coverage`
Used by: Dashboard → "Feature coverage".
```json
{ "all": 4, "some": 8, "none": 5, "total": 17 }
```

### `GET /projects/:projectId/features`
Used by:
- Dashboard → "Most discussed features" (`sort=mentions&limit=5`)
- The Features page (`view`, `q` and `sort` come from its tabs, search box and sort menu)

| Param | Values |
|---|---|
| `view` | `all` (default); `requested` = at least one want; `gap` = no vendor offers it; `pain` = at least one dislike |
| `q` | Case-insensitive search on the feature name |
| `sort` | `mentions` (default; ties go to the older feature first), `newest` (by `createdAt`), or `name` |
| `limit` | Optional |
| Filters | Yes. They change `mentions`, `sentiment`, and therefore which features count as requested or pain points. |

`total` counts matches in the requested `view`. `facets` gives the count for **every** view, after `q` and filters are applied. They become the numbers on the Features page tabs, so the page needs only one request.
```json
{
  "items": [
    {
      "id": "ftr_1",
      "name": "Dashboard",
      "coverage": "all",
      "vendorIds": ["vnd_1", "vnd_2", "vnd_3"],
      "mentions": 2,
      "sentiment": { "like": 2, "dislike": 0, "want": 0 }
    }
  ],
  "total": 17,
  "facets": { "all": 17, "requested": 8, "gap": 5, "pain": 3 }
}
```

### `GET /projects/:projectId/features/:featureId`
Used by: the feature page header (name, coverage, feedback pill) and the "What people said" counts. Same shape as a list item, plus `createdAt`. Returns 404 if the feature isn't in the project, and so do all of the feature sub-routes below.

### `GET /projects/:projectId/features/:featureId/summary`
Used by: Feature page → "Summary". Fields:
- `text` is the AI-written summary, or `null` if there isn't one yet. The UI shows a "not summarized yet" note in that case.
- `basedOn` is the number of responses the summary was written from.
```json
{
  "text": "Every vendor offers notifications, so the issue is control, not availability. …",
  "basedOn": 2,
  "generatedAt": "2026-10-07T12:06:00.000Z"
}
```

### `GET /projects/:projectId/features/:featureId/responses?kind=dislike`
Used by:
- Feature page → "What people said" quotes and the connections diagram
- The Responses tab, where `kind` comes from the All / Likes / Dislikes / Wants chips
- The Responses tab count

Responses come newest first. Each item is a full survey response plus `kinds`: how this response mentioned the feature, usually one kind. The UI quotes the answer field that matches each kind (`like` → `likes`, `dislike` → `dislikes`, `want` → `wants`). The future Responses section can reuse the same response shape.

Params:
- `kind` (`like`, `dislike` or `want`) and `limit` are optional.
- Filters: yes.
```json
{
  "items": [
    {
      "id": "rsp_2",
      "surveyId": "srv_1",
      "group": "pm",
      "vendor": { "id": "vnd_2", "name": "Vendor 2" },
      "submittedAt": "2026-09-26T12:00:00.000Z",
      "likes": "Search finds old documents quickly.",
      "dislikes": "Notifications are noisy.",
      "wants": "Shared comments on documents.",
      "analyzed": true,
      "kinds": ["dislike"]
    }
  ],
  "total": 1
}
```

### `GET /projects/:projectId/features/:featureId/vendors`
Used by: Feature page → "Vendor coverage" and the connections diagram. Returns every vendor in the project, offering vendors first. `sentiment` counts only feedback about this feature from **that vendor's own users**.
```json
{
  "items": [
    { "vendor": { "id": "vnd_2", "name": "Vendor 2" }, "offers": true, "sentiment": { "like": 0, "dislike": 1, "want": 0 } }
  ],
  "total": 3
}
```

### `GET /projects/:projectId/features/:featureId/related?limit=8`
Used by: Feature page → "Mentioned alongside". Returns other features mentioned in the same responses. `sharedResponses` is how many responses mention both, and items are sorted by it, highest first.
```json
{
  "items": [{ "id": "ftr_4", "name": "Search", "coverage": "all", "sharedResponses": 1 }],
  "total": 4
}
```

### `GET /projects/:projectId/vendors?sort=fit`
Used by:
- Dashboard → "Vendor scores"
- The Features page (`sort=name`), to label the per-vendor coverage dots
- The Vendors page

Params:
- `sort` is `fit` (default: `requestsMet` descending, then `responseCount` descending, then name) or `name`.
- `limit` is optional.
- Filters: yes.
Each item also includes:
- `featureCount`: how many features the vendor offers
- `exclusiveCount`: how many of those no other vendor offers
- `sentiment`: likes, dislikes and wants from **its own users**

The Vendors page shows all three. The dashboard ignores them.
```json
{
  "items": [
    {
      "id": "vnd_3",
      "name": "Vendor 3",
      "responseCount": 3,
      "requestsMet": 2,
      "requestsTotal": 8,
      "featureCount": 8,
      "exclusiveCount": 4,
      "sentiment": { "like": 2, "dislike": 1, "want": 3 }
    }
  ],
  "total": 3
}
```

### `GET /projects/:projectId/vendors/:vendorId`
Used by: the vendor page header ("Meets X of Y requests", "Offers X of Y features") and the Responses tab count. Same shape as a list item, plus `featureIds` (the features it offers). Returns 404 if the vendor isn't in the project, and so do all of the vendor sub-routes below.

### `GET /projects/:projectId/vendors/:vendorId/summary`
Used by: Vendor page → "Summary". Same shape as the feature summary: `{ "text": "…" | null, "basedOn": 3, "generatedAt": "…" | null }`.

### `GET /projects/:projectId/vendors/:vendorId/requests`
Used by: Vendor page → "Requests". Returns every requested feature in the project (at least one want) and whether this vendor offers it. Met requests come first, then the most wanted. `wants` counts want mentions across the whole project. Filters: yes.
```json
{
  "items": [
    { "feature": { "id": "ftr_5", "name": "Notifications" }, "offers": true, "wants": 1 },
    { "feature": { "id": "ftr_2", "name": "PDF export" }, "offers": false, "wants": 1 }
  ],
  "total": 8
}
```

### `GET /projects/:projectId/vendors/:vendorId/features`
Used by: Vendor page → "Features offered". Returns the features this vendor offers.
- `exclusive` is true when no other vendor in the project offers the feature. The UI shows it as "Only here".
- `sentiment` counts only feedback from **this vendor's own users**.
- Items with the most feedback come first.
- Filters: yes.
```json
{
  "items": [{ "id": "ftr_11", "name": "File sync", "exclusive": true, "sentiment": { "like": 0, "dislike": 1, "want": 0 } }],
  "total": 8
}
```

### `GET /projects/:projectId/vendors/:vendorId/responses?group=pm`
Used by:
- Vendor page → "What its users said" quotes and the like/dislike/want tiles
- "Who responded"
- The Responses tab, where `group` comes from the group chips

Returns responses about this vendor, newest first. Each item is the survey response shape plus `mentions`: every feature AI linked to the response, and how. `mentions` is empty until AI has read the response (`analyzed: false`).

Params:
- `limit` is optional.
- Filters: yes.
```json
{
  "items": [
    {
      "id": "rsp_6",
      "surveyId": "srv_1",
      "group": "other",
      "vendor": { "id": "vnd_3", "name": "Vendor 3" },
      "submittedAt": "2026-10-07T12:00:00.000Z",
      "likes": "Works well offline.",
      "dislikes": "Syncing is slow on large files.",
      "wants": "Notifications only for things I own.",
      "analyzed": true,
      "mentions": [
        { "feature": { "id": "ftr_10", "name": "Offline mode" }, "kind": "like" },
        { "feature": { "id": "ftr_11", "name": "File sync" }, "kind": "dislike" },
        { "feature": { "id": "ftr_5", "name": "Notifications" }, "kind": "want" }
      ]
    }
  ],
  "total": 3
}
```

### Manual features and feedback
Used by: **Features → Add feature** and the feature page's admin tools and "Added by admins" card. Admin only.

| Route | Body | Success | Errors |
|---|---|---|---|
| `POST /projects/:projectId/features` | `{ "name": "Accessibility (Section 508)", "vendorIds": ["vnd_2"], "feedback": [{ "kind": "want", "group": "sponsor", "vendorId": null, "note": "…" }] }` | `201` `Feature` with `source: "manual"` | `400` bad name, unknown vendor, bad feedback · `409` name taken (ignoring case) |
| `PATCH /projects/:projectId/features/:featureId` | `{ "name"?: "…", "vendorIds"?: [...] }` | `200` `Feature` | `400` · `404` · `409` |
| `DELETE /projects/:projectId/features/:featureId` | none | `204` | `409` survey answers mention it, or it isn't manual |
| `POST /projects/:projectId/features/:featureId/feedback` | `{ "kind": "like", "group": "pd", "vendorId": "vnd_2", "note": "…" }` | `201` `FeedbackEntry` | `400` · `404` |
| `DELETE /projects/:projectId/features/:featureId/feedback/:entryId` | none | `204` | `404` |

Rules:
- A manual like or dislike that names a vendor also **marks that vendor as offering** the feature (the same rule the classifier uses for survey answers). A want never does: it means the vendor doesn't have it yet.
- `vendorIds` on PATCH replaces the full list. Pairs an admin takes off **must stay off**, even if old survey likes exist; the backend records removals so the classifier doesn't add them back.
- Manual entries count in mentions, sentiment, requests, gaps, vendor feedback and scores, exactly like survey mentions.

### Weights and scores
Used by: **Settings → Weights**, the Vendors page Score column and the vendor page "Score" card.

`GET /projects/:projectId/weights` lists every respondent group and every feature with its weight (0–10, default 1). `PUT` (admin) takes `{ "groups"?: [{ "key": "sponsor", "weight": 2 }], "features"?: [{ "id": "ftr_6", "weight": 3 }] }`, changes only those rows, and is all-or-nothing on errors.

`GET /projects/:projectId/scores` ranks vendors. Each like / dislike / want counts its group's weight (`gw`); each feature counts its own weight (`fw`):

| Part | Formula |
|---|---|
| demand(f) | sum of `gw` over f's wants, project-wide |
| coverage(v) | `Σ fw·demand·offers / Σ fw·demand`, the share of weighted demand the vendor offers (1 when nothing is wanted) |
| satisfaction(v) | `Σ fw·gw·(likes − dislikes) / (Σ fw·gw·(likes + dislikes) + 3)` over the features v offers, from its own users. The `+ 3` is three neutral votes every vendor starts with: no feedback is 0, one dislike moves it a little, many dislikes move it toward −1, and weights matter even when a vendor has feedback on one feature. |
| score(v) | `round(100 × (0.7 × coverage + 0.3 × (satisfaction + 1) / 2))`; `mix` in the response gives the 0.7 / 0.3 |

Each `breakdown` line's `contribution` is the points that feature adds above the neutral baseline, e.g. offering the most-wanted feature adds the most, and a dislike takes points away. Scores ignore the date and group filters. `VendorListItem.score` is the same number, and `GET /vendors` sorts by it by default.

### Vendor writes: `POST`, `PATCH`, `DELETE`
Used by: **Settings → Vendors**, where people add vendors, rename them and tick the features each one offers.

Every response must belong to a vendor, so a vendor has to exist before feedback about it can be filed. **Your intake should match each incoming response to one of these vendors.** Do this either by the form it came from, or by a "which vendor" answer matched on name, ignoring case.

| Route | Body | Success | Errors |
|---|---|---|---|
| `POST /projects/:projectId/vendors` | `{ "name": "Prism" }` | `201` with the new `Vendor` (no features yet) | `400` blank or over 80 characters · `409` name already used in this project (ignoring case) |
| `PATCH /projects/:projectId/vendors/:vendorId` | `{ "name"?: "…", "featureIds"?: ["ftr_2", …] }` (at least one) | `200` with the updated `Vendor` | `400` empty body, bad name, or a feature ID not in this project · `404` · `409` duplicate name |
| `DELETE /projects/:projectId/vendors/:vendorId` | none | `204`, no body | `404` · `409` the vendor still has responses |

Rules:
- **Names:** trim them and collapse repeated spaces before saving and comparing.
- **`featureIds` replaces the whole list** of features the vendor offers, and `[]` clears it. Changing it immediately changes coverage, gaps and vendor fit on every page.
- **Never delete a vendor that has responses.** Refuse with `409`. Feedback must always keep its vendor.
- **Error messages are shown to people** as-is under the form, so write them plainly, e.g. `A vendor named "Prism" already exists in this project.`
- **Admin only:** a viewer gets `403`.
- **Testing:** `npm run check:api -- <url> --writes` tests these and every other write using a temporary "Contract check …" vendor, feature and user, which it deletes afterwards.

### `GET /projects/:projectId/responses`
Used by: the Responses page, where every param comes from its toolbar, chips and pagination, kept in the page URL.

| Param | Values |
|---|---|
| `group` | a respondent group (the group chips; only groups with responses get a chip) |
| `vendorId` | One vendor (the Vendor dropdown) |
| `surveyId` | One survey (from a survey card's "View responses" link) |
| `status` | `analyzed` (read by AI) or `pending` (waiting for AI) |
| `q` | Case-insensitive search across the three answers |
| `sort` | `newest` (default) or `oldest` |
| `limit`, `offset` | Paging. The UI asks for 10 at a time (`offset = (page - 1) * 10`). |
| `from`, `to` | Date filters, as elsewhere |

Each item is the response shape with `mentions` (same as the vendor responses endpoint). `total` counts every match, ignoring `limit` and `offset`, so the UI can show "11–20 of 34". `facets` gives the counts for the chips: each one is calculated with all the other filters applied, but not its own. For example, group counts ignore `group` but respect `status`.
```json
{
  "items": [ { "id": "rsp_8", "…": "…", "mentions": [{ "feature": { "id": "ftr_13", "name": "Bulk edit" }, "kind": "want" }] } ],
  "total": 8,
  "facets": {
    "group": { "pm": 4, "congo": 0, "acquisition": 2, "data_cell": 1, "comops": 1, "wit": 0, "pa": 0, "pd": 0, "sponsor": 0, "other": 0 },
    "status": { "analyzed": 8, "pending": 0 }
  }
}
```

### `POST /projects/:projectId/reset`
Used by: **Settings → Reset**. Admin only, and it can't be undone.

Body `{ "confirm": "<the project's exact name>" }`; anything else is `400` and changes nothing. In one transaction it deletes the project's responses and their raw survey submissions (including ones for its forms that were never imported, so editing a vendor doesn't bring them back), mentions, features, manual feedback, vendor offerings, AI summaries and the activity feed. It keeps the project, vendors, survey forms (new submissions still arrive), users and group weights. Returns `200 { "responses": n, "features": n }`. If any step fails, nothing is deleted.

### `POST /projects/:projectId/responses/reread`
Used by: **Reread with AI** on the response page and **Reread responses with no features** on the Surveys page. Admin only.

Body `{ "responseIds": ["rsp_1"] }` queues those responses (1 to 500, all in the project, else `400` / `404`). An empty body `{}` queues every response with no linked features. Returns `202 { "queued": n }`.

The classifier keeps its own list of responses it has read, so it never reads one twice on its own; `analyzed` only means the response was stamped, not that features were found. Queuing stamps the response's `analysis_error` column with `reread:<time>` (no schema change); the classifier reads any response whose stamp it hasn't handled on its next pass (about every 30 s), adds new features and mentions (existing ones stay), then clears the stamp. While the stamp is there, `GET /responses/:responseId` returns `rereadQueued: true` and the page shows "In queue for AI". Responses already queued are skipped, so `queued` counts only new ones.

### `GET /projects/:projectId/responses/:responseId`
Used by: the response page `/projects/:projectId/responses/:responseId`. It's opened from any response card's group name, or from the map's "Open response" button.

A response an admin excluded from analysis returns 404 unless the request adds `?includeExcluded=true`. The response page always adds it, so an excluded response can still be opened and counted again.

The shape is the same as a list item, plus:
- `survey: { id, name }`
- each mention's `coverage`, so the page can mark gaps
- `rereadQueued`: an admin asked the AI to read it again and it hasn't yet
- `includedInAnalysis`, `exclusionReason`, `excludedAt`, `excludedBy`: whether it counts (see `PATCH` below). List items carry these too.
- `sections: [{ title, answers: [{ question, values }] }]`: every answer in the submission, grouped the way the form groups them. The role-based survey sends one nested object per role the respondent picked, and each becomes a titled section; a section inside a section is titled `Outer › Inner`, and questions outside any section have `title: null`. `values` has one entry per choice picked (multi-selects), and a rating is its number as text: the page draws it on the scale the question names (e.g. "(1-10)"). Names, contact details, the timestamp, blanks, and answers identical to likes / dislikes / wants are left out. The AI reads these answers too, so a response with empty likes / dislikes / wants can still link features.
- `answers: [{ question, answer }]`: the older flat list of top-level answers. Kept for older front ends; use `sections`.

### `PATCH /projects/:projectId/responses/:responseId`
Used by: the **Analysis** card on the response page. Admin only.

For a response that shouldn't count: a test, a duplicate, or a biased answer. Body `{ "includedInAnalysis": false, "exclusionReason": "A vendor employee answered about their own product." }` (the reason is required, up to 2,000 characters). The response stays saved and visible on the Responses page with **Show excluded** (`includeExcluded=true`), but it leaves every count, gap, vendor score, chart and the map, and the AI skips it. AI summaries are cleared so they're rewritten without it. `{ "includedInAnalysis": true }` counts it again. Returns `{ id, includedInAnalysis, exclusionReason, excludedAt, excludedBy }`.

Surveys themselves are never excluded: every survey keeps collecting.

Returns 404 if the response isn't in the project.

### `GET /projects/:projectId/surveys`
Used by: the Surveys page (one card per survey) and the Responses page (the survey filter's label).
```json
{
  "items": [
    {
      "id": "srv_1",
      "name": "Platform feedback",
      "source": "google_forms",
      "status": "collecting",
      "createdAt": "2026-09-20T12:00:00.000Z",
      "responseCount": 8,
      "analyzedCount": 8,
      "vendorCount": 3,
      "lastResponseAt": "2026-10-14T12:00:00.000Z",
      "groups": { "pm": 4, "congo": 0, "acquisition": 2, "data_cell": 1, "comops": 1, "wit": 0, "pa": 0, "pd": 0, "sponsor": 0, "other": 0 }
    }
  ],
  "total": 1
}
```
- `source` is `google_forms` for now. Add values as more survey tools are connected.
- `status` is `collecting` or `closed`.
- `vendorCount` is how many distinct vendors the survey's responses are about.

### `GET /projects/:projectId/graph`
Used by: the Relationship map, where `group` comes from its chips.

This is the one view that draws every response, feature and vendor at once, so it gets them all in a single request instead of many small ones.
- `responses` use the same shape as elsewhere, including the answer text, which the map's detail drawer shows.
- `links` has one entry per mention.
- `manual` has every manual feedback entry (same shape as `FeedbackEntry`, plus `featureId`). The map draws them from one **Admins** node in the responses row, and links that node to every manual feature (`features[].source` is `manual`) too, so features an admin added don't float on their own.
- Features with no links, no manual entries, no vendors and `source: "survey"` aren't drawn.
- Filters: yes. They filter responses and therefore links, and manual entries by `createdAt` and group. With `group`, `features` is only the features that group mentioned or an admin added feedback for on their behalf (not every feature a vendor offers). Vendors are always the whole project.
```json
{
  "responses": [
    {
      "id": "rsp_2", "surveyId": "srv_1", "group": "pm",
      "vendor": { "id": "vnd_2", "name": "Vendor 2" },
      "submittedAt": "2026-09-26T12:00:00.000Z",
      "likes": "Search finds old documents quickly.",
      "dislikes": "Notifications are noisy.",
      "wants": "Shared comments on documents.",
      "analyzed": true
    }
  ],
  "features": [{ "id": "ftr_5", "name": "Notifications", "coverage": "all", "vendorIds": ["vnd_1", "vnd_2", "vnd_3"] }],
  "vendors": [{ "id": "vnd_2", "name": "Vendor 2" }],
  "links": [{ "responseId": "rsp_2", "featureId": "ftr_5", "kind": "dislike" }]
}
```
If projects grow to thousands of responses, this endpoint is the one to paginate or pre-aggregate. The rest of the app doesn't depend on it.

### `GET /projects/:projectId/activity?limit=3`
Used by: Dashboard → "Recent activity". Newest first. `limit` defaults to 10. Every event has `id`, `type` and `occurredAt`.
```json
{
  "items": [
    { "id": "evt_1", "type": "features.linked", "occurredAt": "…", "responseId": "rsp_8", "features": [{ "id": "ftr_16", "name": "Report sharing" }] },
    { "id": "evt_2", "type": "gap.detected", "occurredAt": "…", "feature": { "id": "ftr_13", "name": "Bulk edit" } },
    { "id": "evt_3", "type": "response.submitted", "occurredAt": "…", "response": { "id": "rsp_8", "group": "pm", "vendor": { "id": "vnd_1", "name": "Vendor 1" } } }
  ],
  "total": 21
}
```
Event types:
- `response.submitted`: a survey response arrived.
- `features.linked`: AI finished reading a response and linked features to it.
- `gap.detected`: AI found a new feature that no vendor offers.

---

## Coming next (not used yet)

These will follow the same conventions when their pages are built:

- `GET /projects/:projectId/insights`: ranked AI findings for the Insights section
- `GET /projects/:projectId/surveys/:surveyId`: if surveys get their own detail page

## Survey submissions (Settings › Export data)

`GET /survey-submissions` — admins only. Note it sits at the API host's root, **not** under `/api/v1`.
Returns a plain array of every Google Form submission as received, across all projects:
`[{ "id", "form", "submittedAt", "receivedAt", "answers" }]`. A response built from a submission has the id
`rsp_<submission id>`; the UI uses that to keep only the current project's submissions.
