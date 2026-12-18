import type { AmbientChatInputReaderReadingsItemCardsItem } from './ambientChatInputReaderReadingsItemCardsItem';

export type AmbientChatInputReaderReadingsItem = {
  /** @pattern ^\d{4}-\d{2}-\d{2}$ */
  date: string;
  /**
     * @minLength 1
     * @maxLength 300
     */
  question?: string;
  /**
     * @minLength 1
     * @maxLength 80
     */
  spreadName: string;
  /**
     * @minLength 1
     * @maxLength 200
     */
  quote?: string;
  /**
     * @minItems 1
     * @maxItems 10
     */
  cards: AmbientChatInputReaderReadingsItemCardsItem[];
};
