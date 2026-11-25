export type ActionLabel = {
  text: string;
  /** The button's font size, in px. */
  fontSize: number;
  /** The button's horizontal padding and border, in px. */
  inset: number;
  /** Width of a piece of the label in the button's font, in px. */
  measure: (text: string) => number;
};

// Mirrors receipt-printer.css: an 8px gap between the actions, and a 16px icon with an 8px gap
// that gives way once a button's content is 7em wide or narrower.
const ACTION_GAP = 8;
const ICON_SPACE = 24;
const ICON_FROM_EM = 7;
// Chinese and Japanese labels may wrap between any two characters, so no single word has to fit.
const WRAPS_ANYWHERE = /[぀-ヿ㐀-鿿]/;

/**
 * Whether the receipt actions should each take a full row: true when a whole word of any label cannot fit
 * one of the side-by-side columns. Judged from the columns' width, so the answer does not change once stacked.
 */
export function actionsNeedStacking(rowWidth: number, labels: ActionLabel[]): boolean {
  if (!(rowWidth > 0) || !labels.length) return false;
  const column = (rowWidth - ACTION_GAP * (labels.length - 1)) / labels.length;
  return labels.some(label => {
    const content = column - label.inset;
    const room = content - (content > label.fontSize * ICON_FROM_EM ? ICON_SPACE : 0);
    return label.text.split(/\s+/).some(word => word !== "" && !WRAPS_ANYWHERE.test(word) && label.measure(word) > room + .5);
  });
}
