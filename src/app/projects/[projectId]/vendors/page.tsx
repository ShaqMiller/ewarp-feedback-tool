import type { Metadata } from "next";
import Link from "next/link";
import { ExportMenu } from "@/components/ui/ExportMenu";
import { exportHref } from "@/components/ui/exportHref";
import { GearIcon } from "@/components/ui/icons";
import { api, orNotFound } from "@/lib/api";
import { plural } from "@/lib/format";
import { AsyncSlot } from "@/components/ui/AsyncSlot";
import { TopBar } from "@/components/shell/TopBar";
import { VendorTable, VendorTableSkeleton } from "@/components/vendors/VendorTable";

export const metadata: Metadata = { title: "Vendors" };

export default async function VendorsPage({ params }: PageProps<"/projects/[projectId]/vendors">) {
  const { projectId } = await params;
  const [project, me] = await Promise.all([orNotFound(api.getProject(projectId)), api.getMe()]);
  const { vendors, features } = project.counts;
  const linkClass =
    "inline-flex h-[32px] items-center gap-1.5 rounded-[7px] border border-line bg-surface px-3 text-[12.5px] font-medium transition-colors hover:bg-chip";

  return (
    <>
      <TopBar crumbs={[{ label: project.name, href: `/projects/${project.id}` }, { label: "Vendors" }]} />
      <main className="flex flex-col gap-4 px-4 py-5 sm:px-6 sm:py-[22px]">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.015em]">Vendors</h1>
            <p className="text-[13px] text-muted">
              {vendors > 0
                ? `${plural(vendors, "vendor")}, ranked by score: requested features they offer and what their users say`
                : "No vendors in this project yet"}
            </p>
          </div>
          {(me.role === "admin" || vendors >= 2) && (
            <div className="flex flex-wrap gap-2">
              {vendors >= 2 && <Link href={`/projects/${project.id}/vendors/compare`} className={linkClass}>Compare vendors</Link>}
              {me.role === "admin" && (
                <>
                  {vendors > 0 && (
                    <ExportMenu
                      options={[
                        { label: "Vendor scores", hint: "The ranking with the numbers behind each score", href: exportHref(projectId, "vendors") },
                        { label: "Feature × vendor grid", hint: "Which vendor offers which feature", href: exportHref(projectId, "matrix") },
                      ]}
                    />
                  )}
                  <Link href={`/projects/${project.id}/settings/weights`} className={linkClass}>
                    Scoring weights
                  </Link>
                  <Link href={`/projects/${project.id}/settings/vendors`} className={linkClass}>
                    <GearIcon className="size-3.5 text-muted" />
                    Manage vendors
                  </Link>
                </>
              )}
            </div>
          )}
        </div>
        <AsyncSlot title="Vendors" fallback={<VendorTableSkeleton />}>
          <VendorTable projectId={projectId} featureCount={features} />
        </AsyncSlot>
      </main>
    </>
  );
}
