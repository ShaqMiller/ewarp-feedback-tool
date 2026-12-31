import type { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/api/errors";
import { rawExport } from "@/lib/rawExport";

// GET /projects/:projectId/export/raw?include=survey|features&format=csv|json. Admins only.
export async function GET(request: NextRequest, ctx: RouteContext<"/projects/[projectId]/export/raw">) {
  const { projectId } = await ctx.params;
  const include = request.nextUrl.searchParams.get("include");
  const format = request.nextUrl.searchParams.get("format");
  if ((include !== "survey" && include !== "features") || (format !== "csv" && format !== "json")) {
    return new Response("Choose what to export and a file format.", { status: 400 });
  }
  if ((await api.getMe()).role !== "admin") return new Response("Exports are for admins.", { status: 403 });

  try {
    const [project, body] = await Promise.all([api.getProject(projectId), rawExport(projectId, include, format)]);
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const name = include === "survey" ? "survey-data" : "survey-data-with-features";
    const file = `${slug}-${name}-${new Date().toISOString().slice(0, 10)}.${format}`;
    return new Response(body, {
      headers: {
        "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${file}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof ApiError) return new Response(err.message, { status: err.status });
    throw err;
  }
}
