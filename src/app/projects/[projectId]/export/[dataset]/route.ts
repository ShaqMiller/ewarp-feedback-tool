import type { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/api/errors";
import { toCsv } from "@/lib/csv";
import { DATASETS, type Dataset } from "@/lib/exports";

// GET /projects/:projectId/export/:dataset?…: downloads a page's data as CSV. Admins only.
// Takes the same filters as the page it's on (e.g. ?group=pm&vendor=vnd_2 on Responses).
export async function GET(request: NextRequest, ctx: RouteContext<"/projects/[projectId]/export/[dataset]">) {
  const { projectId, dataset } = await ctx.params;
  if (!(dataset in DATASETS)) return new Response("No such export.", { status: 404 });
  if ((await api.getMe()).role !== "admin") return new Response("Exports are for admins.", { status: 403 });

  try {
    const [project, table] = await Promise.all([
      api.getProject(projectId),
      DATASETS[dataset as Dataset]({ projectId, params: request.nextUrl.searchParams, origin: request.nextUrl.origin }),
    ]);
    const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const file = `${slug(project.name)}-${slug(table.name)}-${new Date().toISOString().slice(0, 10)}.csv`;
    return new Response(toCsv(table.header, table.rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${file}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof ApiError) return new Response(err.message, { status: err.status });
    throw err;
  }
}
