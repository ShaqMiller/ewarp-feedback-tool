import type { Metadata } from "next";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Export data" };

const CHOICES = [
  {
    name: "include",
    legend: "What to export",
    options: [
      { value: "survey", label: "Survey data only", hint: "Every answer as the form sent it, including names and contact details." },
      { value: "features", label: "Survey data with features", hint: "The same, plus the vendor and the features AI found in each response." },
    ],
  },
  {
    name: "format",
    legend: "File format",
    options: [
      { value: "csv", label: "CSV", hint: "Opens in Excel, Numbers or Google Sheets." },
      { value: "json", label: "JSON", hint: "For scripts and other tools." },
    ],
  },
];

// A plain form: the route answers with a file, so the browser downloads it and stays on this page.
export default async function ExportPage({ params }: PageProps<"/projects/[projectId]/settings/export">) {
  const { projectId } = await params;

  return (
    <form
      method="get"
      action={`/projects/${projectId}/export/raw`}
      className="flex flex-col gap-4 rounded-[10px] border border-line bg-surface p-4"
    >
      {CHOICES.map((group) => (
        <fieldset key={group.name}>
          <legend className="mb-2 text-[13.5px] font-semibold">{group.legend}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {group.options.map((o, i) => (
              <label
                key={o.value}
                className="flex cursor-pointer gap-2.5 rounded-[10px] border border-line p-3 has-checked:border-accent has-checked:ring-1 has-checked:ring-accent"
              >
                <input type="radio" name={group.name} value={o.value} defaultChecked={i === 0} className="mt-0.5" />
                <span>
                  <span className="block text-[13px] font-medium">{o.label}</span>
                  <span className="block text-xs text-muted">{o.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <Button type="submit" variant="primary" className="self-start">
        Export data
      </Button>
    </form>
  );
}
