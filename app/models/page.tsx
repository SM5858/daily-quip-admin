import AdminNav from "@/components/admin-nav";
import CrudSection, { type Field } from "@/components/crud-section";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getModels, getProviders } from "@/lib/platform-data";

export const dynamic = "force-dynamic";

const PROVIDER_FIELDS: Field[] = [
  { name: "name", label: "Name", required: true, placeholder: "Google AI Studio" },
  { name: "slug", label: "Slug", required: true, placeholder: "google-ai-studio", mono: true },
  {
    name: "base_url",
    label: "Base URL",
    required: true,
    mono: true,
    placeholder: "https://generativelanguage.googleapis.com/v1beta",
  },
  { name: "notes", label: "Notes", type: "textarea" },
  { name: "enabled", label: "enabled", type: "checkbox" },
];

export default async function ModelsPage() {
  const { profile } = await requireSuperadmin();
  const [providers, models] = await Promise.all([getProviders(), getModels()]);

  const providerName = new Map(providers.map((row) => [row.id, row.name]));

  const modelFields: Field[] = [
    {
      name: "provider_id",
      label: "Provider",
      type: "select",
      required: true,
      options: providers.map((row) => ({ value: row.id, label: row.name })),
    },
    { name: "model_id", label: "Model id", required: true, mono: true, placeholder: "gemini-3.6-flash" },
    { name: "label", label: "Label", required: true, placeholder: "Gemini 3.6 Flash" },
    {
      name: "modality",
      label: "Modality",
      type: "select",
      required: true,
      options: [
        { value: "text", label: "Text — writes captions" },
        { value: "image", label: "Image — for prompt chain image steps" },
      ],
    },
    { name: "sort_order", label: "Order", type: "number", placeholder: "10" },
    { name: "notes", label: "Notes", type: "textarea" },
    { name: "is_default", label: "default", type: "checkbox" },
    { name: "enabled", label: "enabled", type: "checkbox" },
  ];

  return (
    <>
      <AdminNav profile={profile} />
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="LLM"
          title="Providers and models"
          description="The public app reads this table to decide which model to call, in which order. It used to be a hardcoded array."
        />

        <Card className="mb-6">
          <p className="text-sm text-muted">
            Models are tried in <strong>Order</strong>, lowest first, skipping
            disabled rows. A 429 or 503 — which the free tier returns under load
            — moves on to the next one. Disable a model here and the next
            generation stops using it.
          </p>
          <p className="mt-3 text-sm text-muted">
            <strong>Modality</strong> keeps the two populations apart: the public
            app only ever tries text models, and the prompt chain tool only
            tries image models for a step whose output is an image. One registry,
            two consumers.
          </p>
        </Card>

        <section className="mb-10">
          <h2 className="mb-3 text-sm font-semibold">Providers</h2>
          <CrudSection
            table="llm_providers"
            fields={PROVIDER_FIELDS}
            rows={providers.map((provider) => ({
              id: provider.id,
              values: { ...provider },
              summary: (
                <>
                  <p className="flex items-center gap-2 font-medium">
                    {provider.name}
                    {!provider.enabled && <Badge tone="warn">disabled</Badge>}
                  </p>
                  <p className="mt-1 truncate font-mono text-xs text-muted">
                    {provider.base_url}
                  </p>
                  {provider.notes ? (
                    <p className="mt-1 text-sm text-muted">{provider.notes}</p>
                  ) : null}
                </>
              ),
            }))}
          />
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold">Models</h2>
          <CrudSection
            table="llm_models"
            fields={modelFields}
            rows={models.map((model) => ({
              id: model.id,
              values: { ...model },
              summary: (
                <>
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {model.label}
                    {model.modality === "image" ? (
                      <Badge tone="accent">image</Badge>
                    ) : null}
                    {model.is_default ? <Badge tone="accent">default</Badge> : null}
                    {!model.enabled && <Badge tone="warn">disabled</Badge>}
                    <span className="text-xs font-normal text-muted">
                      order {model.sort_order}
                    </span>
                  </p>
                  <p className="mt-1 font-mono text-xs text-muted">
                    {model.model_id} ·{" "}
                    {providerName.get(model.provider_id) ?? "unknown provider"}
                  </p>
                  {model.notes ? (
                    <p className="mt-1 text-sm text-muted">{model.notes}</p>
                  ) : null}
                </>
              ),
            }))}
          />
        </section>
      </div>
    </>
  );
}
