import { motion } from "framer-motion";
import { useLanguage } from "../../../lib/i18n";
import { useMotionPolicy } from "../../../lib/motionPolicy";
import type { RitualCard } from "../logic/createHiddenDeck";
import type { TarotCardArtId } from "../logic/cardImageMap";
import {
  getDefaultTarotCardBackForStyle,
  getTarotCardBackImage,
  type TarotCardBackId,
  type TarotCardBackStyle,
} from "../logic/cardBacks";
import { HintTarotCardFront } from "./HintTarotCardFront";

type TarotCardVisualProps = {
  card?: RitualCard;
  faceDown?: boolean;
  revealed?: boolean;
  compact?: boolean;
  subtleBack?: boolean;
  active?: boolean;
  selected?: boolean;
  backStyle?: TarotCardBackStyle;
  cardBackId?: TarotCardBackId;
  cardArtId?: TarotCardArtId;
  positionLabel?: string;
  ariaLabel?: string;
  pressed?: boolean;
  ariaControls?: string;
  className?: string;
  showFrontCaption?: boolean;
  instantReveal?: boolean;
  reduceMotion?: boolean;
  onClick?: () => void;
};

function BackDesign({
  subtle = false,
  backStyle = "nocturne",
  cardBackId,
}: {
  compact?: boolean;
  subtle?: boolean;
  backStyle?: TarotCardBackStyle;
  cardBackId?: TarotCardBackId;
}) {
  const styles: Record<TarotCardBackStyle, {
    surface: string;
    borderColor: string;
    filter: string;
    imageOpacity: number;
    shadow: string;
  }> = {
    nocturne: {
      surface: "linear-gradient(155deg,#2d527d,#173452 58%,#0b1a2d)",
      borderColor: "rgba(231,197,121,0.86)",
      filter: "none",
      imageOpacity: 1,
      shadow: "0 10px 18px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.18), inset 0 -14px 24px rgba(0,0,0,0.24)",
    },
    ivory: {
      surface: "linear-gradient(155deg,#fff4d8,#ead7aa 58%,#cab477)",
      borderColor: "rgba(181,136,55,0.68)",
      filter: "none",
      imageOpacity: 1,
      shadow: "0 10px 18px rgba(58,42,20,0.24), inset 0 1px 0 rgba(255,255,255,0.60), inset 0 -14px 24px rgba(96,70,34,0.12)",
    },
    rose: {
      surface: "linear-gradient(155deg,#fffaf5,#f2eef2 52%,#deddea)",
      borderColor: "rgba(185,153,101,0.52)",
      filter: "none",
      imageOpacity: 1,
      shadow: "0 10px 18px rgba(74,58,82,0.14), inset 0 1px 0 rgba(255,255,255,0.68), inset 0 -14px 24px rgba(111,94,128,0.08)",
    },
  };
  const style = styles[backStyle];
  const imageUrl = getTarotCardBackImage(cardBackId ?? getDefaultTarotCardBackForStyle(backStyle));
  const imageOpacity = subtle ? style.imageOpacity * 0.68 : style.imageOpacity;
  const shadow = subtle
    ? "0 6px 12px rgba(0,0,0,0.30), inset 0 1px 0 rgba(255,255,255,0.10), inset 0 -10px 18px rgba(0,0,0,0.16)"
    : style.shadow;

  return (
    <div
      className="absolute inset-0 overflow-hidden rounded-[10px] border"
      style={{
        background: style.surface,
        borderColor: style.borderColor,
        boxShadow: shadow,
      }}
    >
      <div
        className="absolute inset-0 bg-center bg-no-repeat"
        style={{
          backgroundImage: `url("${imageUrl}")`,
          backgroundSize: "100% 100%",
          filter: style.filter,
          opacity: imageOpacity,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[10px]"
        style={{
          boxShadow:
            "inset 0 0 0 1px rgba(255,255,255,0.08), inset 0 -18px 28px rgba(0,0,0,0.16)",
        }}
      />
    </div>
  );
}

export function TarotCardVisual({
  card,
  faceDown = true,
  revealed = false,
  compact = false,
  subtleBack = false,
  active = false,
  selected = false,
  backStyle = "nocturne",
  cardBackId,
  cardArtId = "original",
  positionLabel,
  ariaLabel,
  pressed,
  ariaControls,
  className = "",
  showFrontCaption = true,
  instantReveal = false,
  reduceMotion: motionPreference,
  onClick,
}: TarotCardVisualProps) {
  const { t } = useLanguage();
  const { reduced } = useMotionPolicy();
  const reduceMotion = reduced || motionPreference;
  const isFront = Boolean(card && (revealed || card.revealed) && !faceDown);
  const accessibleLabel = ariaLabel ?? (isFront && card
    ? `${card.name}, ${t(`tarot.flow.chat.${card.orientation}`)}`
    : t("tarot.flow.design.cardBack"));
  const Card = onClick ? motion.button : motion.div;

  return (
    <Card
      {...(onClick ? { type: "button" as const, onClick } : { role: "img" })}
      aria-label={accessibleLabel}
      aria-pressed={pressed}
      aria-controls={ariaControls}
      className={`relative block shrink-0 rounded-[12px] outline-none ${!onClick ? "pointer-events-none" : ""} ${compact ? "h-[82px] w-[54px] sm:h-[98px] sm:w-[64px] md:h-[112px] md:w-[72px]" : "h-[218px] w-[132px] sm:h-[264px] sm:w-[160px] md:h-[294px] md:w-[178px]"} ${className}`}
      animate={{
        y: selected ? -18 : 0,
        scale: selected ? 1.035 : 1,
      }}
      whileTap={onClick ? { scale: 0.985 } : undefined}
      transition={
        reduceMotion
          ? { duration: 0.01 }
          : { type: "spring", stiffness: 220, damping: 24 }
      }
      style={{
        boxShadow: active
          ? "0 0 0 1px rgba(232,195,118,0.42), 0 0 30px rgba(232,195,118,0.22), 0 18px 32px rgba(0,0,0,0.44)"
          : "0 8px 16px rgba(0,0,0,0.34)",
      }}
    >
      <motion.div
        className="absolute inset-0 rounded-[10px]"
        animate={{ rotateY: isFront ? 180 : 0 }}
        transition={{
          duration: reduceMotion || instantReveal ? 0.01 : 0.92,
          ease: [0.2, 0.74, 0.18, 1],
        }}
        style={{ transformStyle: "preserve-3d" }}
      >
        <div className="absolute inset-0 backface-hidden">
          <BackDesign compact={compact} subtle={subtleBack} backStyle={backStyle} cardBackId={cardBackId} />
        </div>
        {isFront && card && (
          <div
            className="absolute inset-0 backface-hidden"
            style={{ transform: "rotateY(180deg)" }}
          >
            <HintTarotCardFront
              card={card}
              compact={compact}
              backStyle={backStyle}
              cardArtId={cardArtId}
              positionLabel={positionLabel}
              showCaption={showFrontCaption}
            />
          </div>
        )}
      </motion.div>
    </Card>
  );
}
