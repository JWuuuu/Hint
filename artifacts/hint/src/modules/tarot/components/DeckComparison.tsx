import { useState } from "react";
import { ChevronLeft, ChevronRight, RotateCw } from "lucide-react";
import { useLanguage } from "../../../lib/i18n";
import { CARD_FACE_STYLES, type CardFaceId } from "../../hold/useHoldFlow";
import { RITUAL_TAROT_DECK } from "../logic/createHiddenDeck";
import { getTarotCardImage } from "../logic/cardImageMap";
import { receiptCardName } from "../logic/receiptCopy";

const copy = {
  en: ["Compare all 78 cards", "Preview card", "Previous card", "Next card", "Reversed", "Preview unavailable", "Choose the artwork you’ll see when you turn over a card."],
  zh: ["对比全部 78 张牌", "预览牌面", "上一张牌", "下一张牌", "逆位", "无法加载预览", "选择翻牌时看到的插画风格。"],
  es: ["Comparar las 78 cartas", "Vista previa de la carta", "Carta anterior", "Carta siguiente", "Invertida", "Vista previa no disponible", "Elige el estilo que verás al dar la vuelta a una carta."],
  ja: ["78枚すべてを見比べる", "カードをプレビュー", "前のカード", "次のカード", "逆位置", "プレビューできません", "カードをめくったときに表示される絵柄を選びます。"],
  ko: ["카드 78장 비교하기", "카드 미리보기", "이전 카드", "다음 카드", "역방향", "미리보기를 불러올 수 없습니다", "카드를 뒤집을 때 보이는 그림을 선택하세요."],
} as const;

function PreviewImage({ src, name, reversed, large = false }: {
  src: string; name: string; reversed: boolean; large?: boolean;
}) {
  const { language, t } = useLanguage();
  const [failed, setFailed] = useState(false);
  if (failed) {
    if (!large) return <span aria-hidden className="font-serif text-xl">H</span>;
    return <div className="text-center text-sm">
      <p role="status">{copy[language][5]}</p>
      <button type="button" className="min-h-11 underline" onClick={() => setFailed(false)}>{t("quality.retry")}</button>
    </div>;
  }
  return <img src={src} alt={large ? name : ""} draggable={false} onError={() => setFailed(true)}
    style={{ transform: reversed ? "rotate(180deg)" : undefined }}
    className="max-h-full max-w-full rounded-[5px] object-contain shadow-md" />;
}

export function DeckComparison({ face, onChoose }: { face: CardFaceId; onChoose: (id: CardFaceId) => void }) {
  const { t, language } = useLanguage();
  const [compare, preview, previous, next, reverse, , instructions] = copy[language];
  const [expanded, setExpanded] = useState(false);
  const [index, setIndex] = useState(2);
  const [reversed, setReversed] = useState(false);
  // The preview has its own ordering. Browsing and turning it never touch the draw.
  const card = RITUAL_TAROT_DECK[index]!;
  const name = receiptCardName(card.cardId, index, language);
  const image = getTarotCardImage(card.cardId, face);
  const faceLabel = t(`tarot.cardFace.${face}.label`);
  function move(step: number) {
    const count = RITUAL_TAROT_DECK.length;
    setIndex(current => (current + step + count) % count);
  }

  return <section className="min-w-0 text-[var(--room-ink,#4a4050)]">
    <p className="text-sm leading-snug">{instructions}</p>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
      className="my-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border border-current/25 px-3 text-left text-sm font-semibold">
      {compare}<ChevronRight size={16} aria-hidden className={expanded ? "rotate-90" : ""} />
    </button>
    {expanded && <div data-testid="deck-comparison" className="mb-3 grid min-w-0 gap-2 rounded-[18px] bg-[var(--room-panel,#fff)]/40 p-2">
      <select aria-label={preview} value={card.cardId} className="min-h-11 w-full min-w-11 rounded-xl bg-transparent px-2 text-base"
        onChange={event => {
          const choice = RITUAL_TAROT_DECK.findIndex(item => item.cardId === event.target.value);
          if (choice >= 0) setIndex(choice);
        }}>
        {RITUAL_TAROT_DECK.map((item, i) => <option key={item.cardId} value={item.cardId}>{receiptCardName(item.cardId, i, language)}</option>)}
      </select>
      <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center">
        <button type="button" aria-label={previous} onClick={() => move(-1)} className="grid size-11 place-items-center"><ChevronLeft aria-hidden /></button>
        <div className="flex h-[clamp(160px,32dvh,310px)] min-w-0 items-center justify-center">
          {image && <PreviewImage key={image} large src={image} name={name} reversed={reversed} />}
        </div>
        <button type="button" aria-label={next} onClick={() => move(1)} className="grid size-11 place-items-center"><ChevronRight aria-hidden /></button>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-3 text-sm">
        <span aria-live="polite" aria-atomic="true"><span className="sr-only">{name}, </span>{faceLabel} · {index + 1} / {RITUAL_TAROT_DECK.length}</span>
        <button type="button" aria-pressed={reversed} onClick={() => setReversed(!reversed)}
          className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 aria-pressed:underline">
          <RotateCw size={15} aria-hidden />{reverse}
        </button>
      </div>
    </div>}
    <div className="grid grid-cols-2 gap-2">
      {CARD_FACE_STYLES.map(item => {
        const selected = item.id === face;
        const src = getTarotCardImage(expanded ? card.cardId : item.previewCards[1] ?? "2-high-priestess", item.id);
        return <button key={item.id} type="button" data-testid={`tarot-card-front-${item.id}`}
          onClick={() => onChoose(item.id)} aria-pressed={selected}
          className={`relative min-w-11 rounded-[18px] border p-2 text-left transition active:scale-[0.98] ${selected
            ? "border-[#d7a85e] bg-[var(--room-panel,#fff)]/78 shadow-[0_12px_28px_rgba(121,82,93,0.14)]"
            : "border-white/54 bg-[var(--room-panel,#fff)]/30"}`}>
          {selected && <span aria-hidden className="absolute right-2 top-1 font-bold">✓</span>}
          <span className="flex h-[clamp(70px,12dvh,112px)] items-center justify-center">
            {src && <PreviewImage key={src} src={src} name={name} reversed={expanded && reversed} />}
          </span>
          <span className="mt-2 block text-center [overflow-wrap:anywhere] text-xs font-bold">{t(`tarot.cardFace.${item.id}.label`)}</span>
        </button>;
      })}
    </div>
  </section>;
}
