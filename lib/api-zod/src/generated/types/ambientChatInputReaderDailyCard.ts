import type { AmbientChatInputReaderDailyCardOrientation } from './ambientChatInputReaderDailyCardOrientation';

export type AmbientChatInputReaderDailyCard = {
  /**
     * @minLength 1
     * @maxLength 80
     */
  name: string;
  orientation: AmbientChatInputReaderDailyCardOrientation;
  /**
     * @minLength 1
     * @maxLength 100
     */
  keyword: string;
};
