import type { AmbientChatInputReaderReadingsItemCardsItemOrientation } from './ambientChatInputReaderReadingsItemCardsItemOrientation';

export type AmbientChatInputReaderReadingsItemCardsItem = {
  /**
     * @minLength 1
     * @maxLength 80
     */
  name: string;
  orientation: AmbientChatInputReaderReadingsItemCardsItemOrientation;
};
