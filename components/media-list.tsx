"use client";

import MediaRow, { type MediaItem } from "@/components/media-row";

/**
 * A thin client wrapper so the list of every posted caption (used to count how
 * far a selected phrase has spread) crosses to the browser once, not once per
 * row.
 */
export default function MediaList({
  items,
  banned,
  corpus,
  query,
}: {
  items: MediaItem[];
  banned: string[];
  corpus: string[];
  query: string;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <MediaRow
          key={item.id}
          item={item}
          banned={banned}
          corpus={corpus}
          query={query}
        />
      ))}
    </ul>
  );
}
