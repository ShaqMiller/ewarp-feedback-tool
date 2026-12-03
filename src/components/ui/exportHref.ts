// The download URL for one dataset, carrying the page's own filters.
export function exportHref(projectId: string, dataset: string, params?: Record<string, string | undefined>) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v) search.set(k, v);
  return `/projects/${projectId}/export/${dataset}${search.size ? `?${search}` : ""}`;
}
