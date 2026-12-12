/** Scoped, revisioned drafts. Empty text is a draft too (it may delete a saved note). */
export type TextDraft = { text: string; revision: string; editedAt?: string };
export const textDraftKey = (scope: string, owner: string, date = "") =>
  `hint_text_draft_v1:${encodeURIComponent(owner)}:${scope}:${date}`;
export function readTextDraft(key: string): TextDraft | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    return value && typeof value.text === "string" && typeof value.revision === "string" ? value : null;
  } catch { return null; }
}
export function writeTextDraft(key: string, text: string): { draft: TextDraft; saved: boolean } {
  const draft = { text, revision: crypto.randomUUID(), editedAt: new Date().toISOString() };
  try {
    const value = JSON.stringify(draft);
    localStorage.setItem(key, value);
    return { draft, saved: localStorage.getItem(key) === value };
  }
  catch { return { draft, saved: false }; }
}
export function clearTextDraft(key: string, submitted: TextDraft): boolean {
  try {
    const value = localStorage.getItem(key);
    if (value === null || JSON.parse(value)?.revision !== submitted.revision) return true;
    localStorage.removeItem(key);
    return localStorage.getItem(key) !== value;
  } catch { return false; }
}
