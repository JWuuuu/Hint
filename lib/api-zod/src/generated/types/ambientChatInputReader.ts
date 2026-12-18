import type { AmbientChatInputReaderDailyCard } from './ambientChatInputReaderDailyCard';
import type { AmbientChatInputReaderLanguage } from './ambientChatInputReaderLanguage';
import type { AmbientChatInputReaderReadingsItem } from './ambientChatInputReaderReadingsItem';
import type { AmbientSign } from './ambientSign';

/**
 * Optional device context, at most 1500 characters as compact JSON, newest readings first.
 */
export type AmbientChatInputReader = {
  language: AmbientChatInputReaderLanguage;
  /**
     * @minLength 1
     * @maxLength 64
     */
  firstName?: string;
  sunSign?: AmbientSign;
  moonSign?: AmbientSign;
  risingSign?: AmbientSign;
  dailyCard?: AmbientChatInputReaderDailyCard;
  /**
     * @minItems 1
     * @maxItems 3
     */
  readings?: AmbientChatInputReaderReadingsItem[];
};
