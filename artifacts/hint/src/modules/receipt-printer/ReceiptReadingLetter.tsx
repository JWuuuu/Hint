import type { HintLanguage } from "../../lib/i18n";
import type { TarotReceiptModel } from "../tarot/logic/shareReceipt";
import { receiptText } from "./receiptStrings";
import "./receipt-reading.css";

/** Reflow the public contents of the printed letter at the reader’s preferred text size. */
export function ReceiptReadingLetter({ model }: { model: TarotReceiptModel }) {
  const language: HintLanguage = model.language ?? "en";
  const daily = model.kind === "daily";
  const rows = [
    ...(model.daily?.scores ?? []).map(score => ({ key: `score-${score.key}`, label: score.label, value: String(score.score) })),
    ...(model.daily?.lucky ?? []).map(item => ({ key: `lucky-${item.key}`, label: item.label, value: item.value })),
  ];
  return <article className="receipt-reading" data-testid="receipt-reading-letter" data-receipt-theme={model.theme ?? "dark"} lang={language}>
    <p className="receipt-reading__brand">{model.labels.brand}</p>
    <h2 className="receipt-reading__title">{daily ? model.title : receiptText(language, "tarotReading")}</h2>
    {!daily && <p className="receipt-reading__spread">{model.title}</p>}
    <p className="receipt-reading__date">{model.date}</p>
    {model.question && <p className="receipt-reading__question">“{model.question}”</p>}
    {model.cards.map((card, index) => <section key={index} className="receipt-reading__card">
      {card.image && <img src={card.image} alt="" data-reversed={card.orientation === "reversed" || undefined} />}
      <div>
        {!daily && <p className="receipt-reading__position"><strong>{index + 1}. {card.position}</strong></p>}
        <p className="receipt-reading__name"><strong>{card.name}</strong> <span>{receiptText(language, card.orientation)}</span></p>
        <p className="receipt-reading__meaning">{daily ? model.insight : card.meaning ?? model.insight}</p>
      </div>
    </section>)}
    {!daily && model.personal && <p className="receipt-reading__meaning">{model.insight}</p>}
    {rows.length > 0 && <div className="receipt-reading__rows">{rows.map(row => <p key={row.key}><span>{row.label}</span> <strong>{row.value}</strong></p>)}</div>}
    {model.labels.originalText && <p className="receipt-reading__note"><small>{model.labels.originalText}</small></p>}
    {!daily && (model.details ?? []).map(detail => <p key={detail.label} className="receipt-reading__note"><small>{detail.label}: {detail.value}</small></p>)}
    <p className="receipt-reading__closing">{model.labels.footer}</p>
  </article>;
}
