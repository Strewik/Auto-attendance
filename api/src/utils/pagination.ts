export type CursorPage<T> = {
  data: T[];
  nextCursor: string | null;
};

export function getNextCursor<T extends { _id: any }>(items: T[], limit: number): string | null {
  if (!items || items.length < limit) return null;
  const last = items[items.length - 1];
  return String(last._id);
}

