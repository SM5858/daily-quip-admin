import AdminNav from "@/components/admin-nav";
import CrudSection, { type Field } from "@/components/crud-section";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getTerms } from "@/lib/platform-data";

export const dynamic = "force-dynamic";

const FIELDS: Field[] = [
  { name: "term", label: "Term", required: true, placeholder: "Butler" },
  {
    name: "kind",
    label: "Kind",
    type: "select",
    options: [
      { value: "flavor", label: "flavor — feed it to the model" },
      { value: "banned", label: "banned — tell the model to avoid it" },
    ],
    required: true,
  },
  {
    name: "definition",
    label: "Definition",
    type: "textarea",
    placeholder: "What a newcomer would need told.",
  },
  { name: "enabled", label: "enabled", type: "checkbox" },
];

export default async function TermsPage() {
  const { profile } = await requireSuperadmin();
  const terms = await getTerms();

  const flavor = terms.filter((term) => term.kind === "flavor").length;

  return (
    <>
      <AdminNav profile={profile} />
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="Terms"
          title="Campus vocabulary"
          description="Fed into the prompt so the model knows what Butler and the 1 train are. Banned terms are listed back to it as words to avoid."
        />

        <Card
          title={`${terms.length} terms · ${flavor} flavor · ${terms.length - flavor} banned`}
          className="mb-6"
        >
          <p className="text-sm text-muted">
            The <code className="font-mono">{"{{terms}}"}</code> step of a prompt
            chain is replaced with the enabled rows below. Disable one and the
            next generation stops seeing it — no redeploy.
          </p>
        </Card>

        <CrudSection
          table="terms"
          fields={FIELDS}
          rows={terms.map((term) => ({
            id: term.id,
            values: { ...term },
            summary: (
              <>
                <p className="flex items-center gap-2 font-medium">
                  {term.term}
                  <Badge tone={term.kind === "banned" ? "danger" : "accent"}>
                    {term.kind}
                  </Badge>
                  {!term.enabled && <Badge tone="warn">disabled</Badge>}
                </p>
                {term.definition ? (
                  <p className="mt-1 text-sm text-muted">{term.definition}</p>
                ) : null}
              </>
            ),
          }))}
        />
      </div>
    </>
  );
}
