import AdminNav from "@/components/admin-nav";
import CrudSection, { type Field } from "@/components/crud-section";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getChains, getChainSteps, getExamples } from "@/lib/platform-data";

export const dynamic = "force-dynamic";

/** Only the mix and the on/off switch are editable — steps are read-only. */
const CHAIN_FIELDS: Field[] = [
  { name: "mix_weight", label: "Mix weight (0–100)", type: "number", required: true },
  { name: "enabled", label: "enabled", type: "checkbox" },
];

export default async function PromptsPage() {
  const { profile } = await requireSuperadmin();
  const [chains, steps, examples] = await Promise.all([
    getChains(),
    getChainSteps(),
    getExamples(),
  ]);

  const chainName = new Map(chains.map((chain) => [chain.id, chain.name]));
  const live = chains.filter((chain) => chain.enabled);
  const totalWeight = live.reduce((sum, chain) => sum + chain.mix_weight, 0);

  const exampleFields: Field[] = [
    {
      name: "chain_id",
      label: "Chain",
      type: "select",
      options: chains.map((chain) => ({ value: chain.id, label: chain.name })),
    },
    { name: "input", label: "Input (the topic)", type: "textarea", required: true },
    { name: "output", label: "Output (the caption)", type: "textarea", required: true },
    { name: "sort_order", label: "Order", type: "number" },
    { name: "enabled", label: "enabled", type: "checkbox" },
  ];

  const chainRows = chains.map((chain) => {
    const chainSteps = steps.filter((step) => step.chain_id === chain.id);
    const share =
      chain.enabled && totalWeight > 0
        ? Math.round((chain.mix_weight / totalWeight) * 100)
        : 0;

    return {
      id: chain.id,
      values: { ...chain },
      summary: (
        <>
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {chain.name}
            <Badge tone="accent">{share}% of generations</Badge>
            <span className="text-xs font-normal text-muted">
              weight {chain.mix_weight}
            </span>
            {!chain.enabled && <Badge tone="warn">disabled</Badge>}
          </p>

          {chain.description ? (
            <p className="mt-1 text-sm text-muted">{chain.description}</p>
          ) : null}

          <div
            className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
            aria-hidden="true"
          >
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: `${share}%` }}
            />
          </div>

          <details className="mt-3">
            <summary className="cursor-pointer text-xs text-muted hover:text-foreground">
              {chainSteps.length} steps
            </summary>
            <ol className="mt-2 flex flex-col gap-2">
              {chainSteps.map((step) => (
                <li key={step.id} className="rounded-lg bg-surface-2 p-3 text-xs">
                  <p className="mb-1 font-semibold">
                    {step.position}. {step.label}
                    {!step.enabled && " (disabled)"}
                  </p>
                  <pre className="whitespace-pre-wrap font-mono text-[11px] leading-5 text-muted">
                    {step.template}
                  </pre>
                </li>
              ))}
            </ol>
          </details>
        </>
      ),
    };
  });

  const exampleRows = examples.map((example) => ({
    id: example.id,
    values: { ...example },
    summary: (
      <>
        <p className="flex items-center gap-2 text-xs text-muted">
          <Badge tone="neutral">
            {chainName.get(String(example.chain_id)) ?? "any chain"}
          </Badge>
          {!example.enabled && <Badge tone="warn">disabled</Badge>}
        </p>
        <p className="mt-2 text-sm">
          <span className="text-muted">in:</span> {example.input}
        </p>
        <p className="mt-1 text-sm">
          <span className="text-muted">out:</span> {example.output}
        </p>
      </>
    ),
  }));

  return (
    <>
      <AdminNav profile={profile} />
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="Prompts"
          title="Chains, steps and the mix"
          description="A chain is the ordered set of steps that builds a caption prompt. The mix decides how often each chain is picked."
        />

        <Card title="How the mix is read" className="mb-6">
          <p className="text-sm text-muted">
            Weights are relative, not percentages — a chain&rsquo;s share is its
            weight over the total of the enabled ones.
            {live.length > 0 && totalWeight > 0 ? (
              <>
                {" "}
                Right now:{" "}
                {live
                  .map(
                    (chain) =>
                      `${chain.name} ${Math.round(
                        (chain.mix_weight / totalWeight) * 100
                      )}%`
                  )
                  .join(" · ")}
                .
              </>
            ) : (
              " No chain is enabled, so the app falls back to its built-in prompt."
            )}
          </p>
        </Card>

        <section className="mb-10">
          <h2 className="mb-1 text-sm font-semibold">Chains</h2>
          <p className="mb-3 text-xs text-muted">
            Caption chains only. The other kind — pipeline chains, whose steps
            run in sequence instead of being concatenated — are created,
            reordered and run in the{" "}
            <a
              href="https://github.com/SM5858/daily-quip-chains"
              className="font-medium text-accent hover:underline"
            >
              prompt chain tool
            </a>
            .
          </p>
          <CrudSection
            table="prompt_chains"
            fields={CHAIN_FIELDS}
            rows={chainRows}
            canCreate={false}
            canDelete={false}
          />
        </section>

        <section>
          <h2 className="mb-1 text-sm font-semibold">Generation examples</h2>
          <p className="mb-3 text-xs text-muted">
            Few-shot pairs dropped into the{" "}
            <code className="font-mono">{"{{examples}}"}</code> step of their
            chain.
          </p>
          <CrudSection
            table="generation_examples"
            fields={exampleFields}
            rows={exampleRows}
            empty="No examples yet. The chains run zero-shot without them."
          />
        </section>
      </div>
    </>
  );
}
