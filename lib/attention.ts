import type { GenerationRequest, Term } from "@/lib/platform-types";
import type { Scored } from "@/lib/stats";

/**
 * The overview used to stop at numbers. This turns the same rows into a short
 * list of things somebody should actually do, each with a link to the place
 * where it gets done.
 */

const STOPWORDS = new Set(
  `about above after again against almost along already also although always among another anyone
  anything around because been before behind being below between both cannot could does doing done
  down during each either else enough even ever every everyone everything from gets getting going
  gonna gotta have having here himself herself into itself just know like literally little made make
  makes many maybe might more most much must myself need needs never next nobody none nothing once
  only onto other others ours over really right same says shall should since some someone something
  still such take takes than that that's thats their theirs them then there there's these they
  they're thing things think this those though three through today together tonight under until upon
  very want wants well were what what's when where which while whole whose will with within without
  would year years your you're yours yourself actually honestly basically somehow people person time
  times thinking feels feel look looks come comes goes means mean back away been can't don't didn't
  doesn't isn't wasn't won't it's i'm i've i'll we're we've you've you'll he's she's let's ain't
  first second last week weeks days night morning minutes hours took taking taken currently read
  reading moving moved four five seven eight nine went gone came said tell told asked trying tried
  getting give gave keep keeps kept left start started still spent spend`
    .split(/\s+/)
    .filter(Boolean)
);

function words(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .match(/[a-z][a-z'-]{2,}/g) ?? []
  ).map((word) => word.replace(/^['-]+|['-]+$/g, ""));
}

export type OverusedPhrase = { phrase: string; count: number };

/**
 * Words and two-word phrases that keep turning up across different posted
 * captions. A caption's own topic is excluded (everyone writing about
 * "Morningside" will say Morningside), and so is anything already listed in
 * the vocabulary — flavor terms are supposed to recur, and banned ones are
 * already dealt with.
 */
export function findOverused(
  published: Scored[],
  terms: Term[],
  limit = 6
): OverusedPhrase[] {
  const known = new Set(terms.map((term) => term.term.toLowerCase()));
  const seenIn = new Map<string, Set<string>>();

  const note = (phrase: string, id: string) => {
    const set = seenIn.get(phrase) ?? new Set<string>();
    set.add(id);
    seenIn.set(phrase, set);
  };

  for (const row of published) {
    const topic = new Set(words(row.topic));
    const list = words(row.content);
    const keep = (word: string) =>
      word.length > 3 && !STOPWORDS.has(word) && !topic.has(word);

    list.forEach((word, index) => {
      if (!keep(word)) return;
      note(word, row.id);
      const next = list[index + 1];
      if (next && keep(next)) note(`${word} ${next}`, row.id);
    });
  }

  const threshold = Math.max(3, Math.ceil(published.length * 0.06));
  const candidates = [...seenIn.entries()]
    .map(([phrase, ids]) => ({ phrase, count: ids.size }))
    .filter((row) => row.count >= threshold && !known.has(row.phrase));

  // A two-word phrase that is as common as one of its words is the real
  // finding; the single word on its own would just be noise beside it.
  const phrases = candidates.filter((row) => row.phrase.includes(" "));
  const result = candidates.filter(
    (row) =>
      row.phrase.includes(" ") ||
      !phrases.some(
        (pair) =>
          pair.count >= row.count && pair.phrase.split(" ").includes(row.phrase)
      )
  );

  return result
    .sort((a, b) => b.count - a.count || a.phrase.localeCompare(b.phrase))
    .slice(0, limit);
}

export function isUnseen(row: Scored) {
  return row.published && row.upvotes + row.downvotes === 0;
}

export function isSinking(row: Scored) {
  return row.published && row.score <= -2;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function buildAttention(
  scored: Scored[],
  terms: Term[],
  requests: GenerationRequest[],
  now = Date.now()
) {
  const published = scored.filter((row) => row.published);

  const recent = requests.filter(
    (row) => now - new Date(row.created_at).getTime() < WEEK_MS
  );
  const failed = recent.filter((row) => row.status !== "ok");

  return {
    overused: findOverused(published, terms),
    unseen: published.filter(isUnseen).length,
    sinking: published.filter(isSinking).length,
    failed: failed.length,
    recentRequests: recent.length,
    lastError: failed[0]?.error_message ?? null,
  };
}

export type Attention = ReturnType<typeof buildAttention>;
