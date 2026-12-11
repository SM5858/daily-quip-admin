import AdminNav from "@/components/admin-nav";
import MediaCreate from "@/components/media-create";
import MediaList from "@/components/media-list";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getGenerations, getProfiles, getPrompts, getVotes } from "@/lib/admin-data";
import { isSinking, isUnseen } from "@/lib/attention";
import { getTerms } from "@/lib/platform-data";
import { scoreGenerations } from "@/lib/stats";
import { displayName } from "@/lib/types";
import Link from "next/link";

export const dynamic = "force-dynamic";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "published", label: "Published" },
  { key: "draft", label: "Drafts" },
  { key: "house", label: "House" },
  { key: "human", label: "Human" },
  { key: "unseen", label: "No votes yet" },
  { key: "sinking", label: "Voted down" },
] as const;

export default async function MediaPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { profile } = await requireSuperadmin();
  const params = await searchParams;
  const filter = typeof params.filter === "string" ? params.filter : "all";
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 60) : "";

  const [generations, votes, profiles, prompts, terms] = await Promise.all([
    getGenerations(),
    getVotes(),
    getProfiles(),
    getPrompts(),
    getTerms(),
  ]);

  const scored = [...scoreGenerations(generations, votes).values()];
  const authors = new Map(profiles.map((row) => [row.id, displayName(row)]));
  const needle = query.toLowerCase();

  const visible = scored.filter((item) => {
    if (needle && !item.content.toLowerCase().includes(needle)) return false;
    if (filter === "published") return item.published;
    if (filter === "draft") return !item.published;
    if (filter === "house") return item.is_house;
    if (filter === "human") return !item.is_house;
    if (filter === "unseen") return isUnseen(item);
    if (filter === "sinking") return isSinking(item);
    return true;
  });

  const banned = terms
    .filter((term) => term.kind === "banned" && term.enabled)
    .map((term) => term.term.toLowerCase());
  const queryIsBanned = needle !== "" && banned.includes(needle);

  const href = (key: string) => {
    const search = new URLSearchParams();
    if (key !== "all") search.set("filter", key);
    if (query) search.set("q", query);
    const text = search.toString();
    return text ? `/media?${text}` : "/media";
  };

  return (
    <>
      <AdminNav profile={profile} />

      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="AI media"
          title="Captions"
          description="Create, edit, publish and delete the AI generated captions. Select any word in a caption to ban it from the next one."
        />

        <Card title="New caption" className="mb-6">
          <MediaCreate prompts={prompts} />
        </Card>

        <form action="/media" className="mb-3 flex items-center gap-2">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
          <input
            type="search"
            name="q"
            defaultValue={query}
            aria-label="Search caption text"
            placeholder="Search caption text — a word, a phrase, a joke you are tired of"
            className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none transition-colors focus:border-accent"
          />
          <button
            type="submit"
            className="h-10 shrink-0 rounded-lg border border-line bg-surface px-4 text-sm font-medium transition-colors hover:bg-surface-2"
          >
            Search
          </button>
        </form>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          {FILTERS.map((option) => (
            <Link
              key={option.key}
              href={href(option.key)}
              aria-current={filter === option.key ? "true" : undefined}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                filter === option.key
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-line text-muted hover:bg-surface-2"
              }`}
            >
              {option.label}
            </Link>
          ))}
          <span className="ml-auto text-xs text-muted">
            {visible.length} of {scored.length}
          </span>
        </div>

        {query && (
          <p className="mb-4 flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">
            <span>
              <strong className="text-foreground">{visible.length}</strong>{" "}
              {visible.length === 1 ? "caption says" : "captions say"}{" "}
              <strong className="text-foreground">“{query}”</strong>.
            </span>
            <span>
              {queryIsBanned
                ? "It is banned now, so these are the last of them."
                : "Select it in any caption below to ban it."}
            </span>
            <Link
              href={filter === "all" ? "/media" : `/media?filter=${filter}`}
              className="ml-auto font-medium text-accent hover:underline"
            >
              Clear search
            </Link>
          </p>
        )}

        {visible.length === 0 ? (
          <EmptyState>Nothing matches this filter.</EmptyState>
        ) : (
          <MediaList
            items={visible.map((item) => ({
              ...item,
              author: item.is_house
                ? "Quipbot"
                : (item.user_id && authors.get(item.user_id)) || "Unknown",
            }))}
            banned={banned}
            corpus={scored
              .filter((item) => item.published)
              .map((item) => item.content.toLowerCase())}
            query={query}
          />
        )}
      </div>
    </>
  );
}
