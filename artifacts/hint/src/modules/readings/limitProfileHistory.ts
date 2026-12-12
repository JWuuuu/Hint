// Shared stores are newest first. Only rotate the profile adding this entry.
export function limitProfileHistory<T>(rows: T[], owner: string, limit: number): T[] {
  let count = 0;
  return rows.filter(row => {
    if (!row || typeof row !== "object" || !("anonId" in row) || row.anonId !== owner) return true;
    return ++count <= limit;
  });
}
