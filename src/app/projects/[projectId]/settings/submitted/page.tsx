import type { Metadata } from "next";
import { api } from "@/lib/api";
import type { ResponseListItem } from "@/lib/api/types";
import { Submitters } from "@/components/settings/Submitters";

export const metadata: Metadata = { title: "Submitted" };

// Who has submitted the survey, so an admin can see who still hasn't. Uses GET /responses with includeExcluded
// (every submission counts here, even one left out of the analysis); the backend sends names to admins only, and
// the settings layout already shows this tab to admins only.
export default async function SubmittedPage({ params }: PageProps<"/projects/[projectId]/settings/submitted">) {
  const { projectId } = await params;
  // The layout shows viewers a note instead of this page; don't ask for data a viewer isn't allowed.
  if ((await api.getMe()).role !== "admin") return null;
  const items: ResponseListItem[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await api.listResponses(projectId, { includeExcluded: true, sort: "newest", limit: 500, offset });
    items.push(...page.items);
    if (page.items.length < 500 || items.length >= page.total) break;
  }
  return <Submitters projectId={projectId} responses={items} />;
}
