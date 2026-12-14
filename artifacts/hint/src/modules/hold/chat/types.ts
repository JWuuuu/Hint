export type SpreadType =
  | "single"
  | "three"
  | "relationship"
  | "futureLover"
  | "peachBlossom"
  | "reconciliation"
  | "trueHeart"
  | "loveTree"
  | "xRelationship";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
}

/** Helper: stable id for ephemeral client-side messages. */
export function newMessageId(): string {
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
