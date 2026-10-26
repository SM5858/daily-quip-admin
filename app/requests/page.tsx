import AdminNav from "@/components/admin-nav";
import { Badge, Card, EmptyState, PageHeader, StatTile } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getProfiles } from "@/lib/admin-data";
import { getChains, getRequests, getResponses } from "@/lib/platform-data";
import { formatDateTime } from "@/lib/date";
import { displayName } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  const { profile } = await requireSuperadmin();
  const [requests, responses, chains, profiles] = await Promise.all([
    getRequests(),
    getResponses(),
    getChains(),
    getProfiles(),
  ]);

  const byRequest = new Map<string, typeof responses>();
  for (const response of responses) {
    const list = byRequest.get(response.request_id) ?? [];
    list.push(response);
    byRequest.set(response.request_id, list);
  }

  const chainName = new Map(chains.map((chain) => [chain.id, chain.name]));
  const people = new Map(profiles.map((row) => [row.id, displayName(row)]));

  const ok = requests.filter((row) => row.status === "ok").length;
  const latencies = requests
    .map((row) => row.latency_ms)
    .filter((value): value is number => typeof value === "number")
    .sort((a, b) => a - b);
  const median = latencies.length
    ? latencies[Math.floor(latencies.length / 2)]
    : null;
  const retried = [...byRequest.values()].filter((list) => list.length > 1).length;

  return (
    <>
      <AdminNav profile={profile} />
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="Requests"
          title="Generation log"
          description="Every attempt the public app made, including the ones that failed and never became a caption."
        />

        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label="Requests" value={requests.length} />
          <StatTile label="Succeeded" value={ok} />
          <StatTile label="Failed" value={requests.length - ok} />
          <StatTile
            label="Median latency"
            value={median === null ? "—" : `${(median / 1000).toFixed(1)}s`}
          />
        </div>

        {retried > 0 && (
          <Card className="mb-6">
            <p className="text-sm text-muted">
              <strong className="text-foreground">{retried}</strong>{" "}
              {retried === 1 ? "request" : "requests"} needed more than one model
              — the first choice answered 429 or 503 and the fallback picked it
              up. Each attempt is listed under its request below.
            </p>
          </Card>
        )}

        {requests.length === 0 ? (
          <EmptyState>
            Nothing logged yet. The public app writes a row here on every
            generation, successful or not.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {requests.map((request) => {
              const attempts = byRequest.get(request.id) ?? [];
              return (
                <li
                  key={request.id}
                  className="rounded-xl border border-line bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    {request.status === "ok" ? (
                      <Badge tone="ok">ok</Badge>
                    ) : (
                      <Badge tone="danger">error</Badge>
                    )}
                    <Badge tone="neutral">
                      {chainName.get(String(request.chain_id)) ?? "built-in prompt"}
                    </Badge>
                    <span>
                      {(request.user_id && people.get(request.user_id)) ?? "unknown"}
                    </span>
                    <span>·</span>
                    <span>{formatDateTime(request.created_at)}</span>
                    {request.latency_ms !== null && (
                      <span className="ml-auto tabular-nums">
                        {(request.latency_ms / 1000).toFixed(2)}s
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-sm font-medium">{request.topic}</p>
                  {request.user_input && (
                    <p className="mt-1 text-xs text-muted">
                      angle: {request.user_input}
                    </p>
                  )}
                  {request.error_message && (
                    <p className="mt-2 text-xs text-danger">
                      {request.error_message}
                    </p>
                  )}

                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs text-muted hover:text-foreground">
                      {attempts.length}{" "}
                      {attempts.length === 1 ? "model call" : "model calls"} · prompt
                    </summary>

                    <ul className="mt-2 flex flex-col gap-2">
                      {attempts.map((attempt) => (
                        <li
                          key={attempt.id}
                          className="rounded-lg bg-surface-2 p-3 text-xs"
                        >
                          <p className="flex flex-wrap items-center gap-2">
                            <span className="font-mono">{attempt.model_id}</span>
                            <Badge
                              tone={
                                attempt.http_status && attempt.http_status >= 400
                                  ? "danger"
                                  : "ok"
                              }
                            >
                              {attempt.http_status ?? "—"}
                            </Badge>
                            {attempt.finish_reason && (
                              <span className="text-muted">
                                {attempt.finish_reason}
                              </span>
                            )}
                            {attempt.latency_ms !== null && (
                              <span className="ml-auto tabular-nums text-muted">
                                {(attempt.latency_ms / 1000).toFixed(2)}s
                              </span>
                            )}
                          </p>
                          {attempt.error_message && (
                            <p className="mt-1 text-danger">
                              {attempt.error_message}
                            </p>
                          )}
                          {attempt.output_text && (
                            <p className="mt-1 text-muted">{attempt.output_text}</p>
                          )}
                        </li>
                      ))}
                    </ul>

                    <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-surface-2 p-3 font-mono text-[11px] leading-5 text-muted">
                      {request.prompt}
                    </pre>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
