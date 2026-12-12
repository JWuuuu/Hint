import { useEffect, useState } from "react";
import { readBetaReport, recordBetaEvent } from "../../../lib/betaReport";
import { useLanguage } from "../../../lib/i18n";
import { Lock } from "lucide-react";
import { GARDEN_STYLES } from "../logic/roomBackgrounds";
import type { useRoomStore } from "../logic/useRoomStore";

const copy = {
  en: ["Night Garden", "Test purchase · One time", "Restore purchases", "Waiting for approval", "Purchase cancelled", "No purchase found", "Could not confirm the purchase. Try again."],
  zh: ["夜花园", "测试购买 · 一次性", "恢复购买", "等待批准", "已取消购买", "未找到购买记录", "无法确认购买，请重试。"],
  es: ["Jardín nocturno", "Compra de prueba · Pago único", "Restaurar compras", "Pendiente de aprobación", "Compra cancelada", "No se encontraron compras", "No se pudo confirmar la compra. Vuelve a intentarlo."],
  ja: ["夜の庭", "テスト購入 · 買い切り", "購入を復元", "承認待ち", "購入をキャンセルしました", "購入履歴がありません", "購入を確認できません。再試行してください。"],
  ko: ["밤의 정원", "테스트 구매 · 일회성", "구매 복원", "승인 대기 중", "구매 취소됨", "구매 내역이 없어요", "구매를 확인할 수 없어요. 다시 시도하세요."],
} as const;

const details = {
  en: ["Adds two backgrounds. All readings and six backgrounds stay free.", "Price unavailable", "Check price again", "Would you pay US$1.99 once for both?", "Optional. Your answer stays in your beta report. No purchase or charge.", "Yes", "No", "Unsure", "Answer saved on this device.", "Could not save your answer."],
  zh: ["新增两款背景。所有解读和六款原有背景仍然免费。", "暂时无法获取价格", "重新查询价格", "你愿意一次付 US$1.99 购买这两款背景吗？", "可选。答案只保存在测试报告中，不会下单或扣款。", "愿意", "不愿意", "不确定", "答案已保存在本机。", "未能保存答案。"],
  es: ["Añade dos fondos. Todas las lecturas y seis fondos siguen siendo gratis.", "Precio no disponible", "Volver a consultar el precio", "¿Pagarías US$1.99 una sola vez por ambos?", "Opcional. Solo se guarda en tu informe beta. No se realiza ninguna compra ni cobro.", "Sí", "No", "No sé", "Respuesta guardada en este dispositivo.", "No se pudo guardar la respuesta."],
  ja: ["背景を2種類追加。すべての鑑定と6種類の背景は引き続き無料です。", "価格を取得できません", "価格を再確認", "2種類の背景を買い切りでUS$1.99なら購入しますか？", "回答は任意で、ベータレポートにのみ保存されます。購入や請求はありません。", "はい", "いいえ", "未定", "回答をこの端末に保存しました。", "回答を保存できませんでした。"],
  ko: ["배경 두 가지가 추가돼요. 모든 리딩과 기존 배경 여섯 가지는 계속 무료예요.", "가격을 확인할 수 없어요", "가격 다시 확인", "한 번에 US$1.99로 두 배경을 구매하시겠어요?", "선택 사항이에요. 응답은 베타 보고서에만 저장되며 구매나 결제는 없어요.", "예", "아니요", "모르겠어요", "이 기기에 응답을 저장했어요.", "응답을 저장하지 못했어요."],
} as const;

const lockedLabel = { en: "Locked", zh: "未解锁", es: "Bloqueado", ja: "ロック中", ko: "잠김" };

const answers = ["price_yes", "price_no", "price_unsure"] as const;

function priceStudy() {
  if (import.meta.env.VITE_HINT_PRICE_STUDY !== "1") return null;
  const report = readBetaReport();
  if (!report || Object.values(report.days).some(day => answers.some(answer => day[answer]))) return null;
  return report.sample;
}

function PriceQuestion({ sample }: { sample: string }) {
  const { language } = useLanguage();
  const [, , , question, note, yes, no, unsure, saved, failed] = details[language];
  const [message, setMessage] = useState<"saved" | "failed" | null>(null);
  useEffect(() => {
    if (priceStudy() === sample) recordBetaEvent("price_view");
  }, [sample]);
  function choose(answer: typeof answers[number]) {
    if (priceStudy() !== sample) { setMessage("failed"); return; }
    recordBetaEvent(answer);
    const report = readBetaReport();
    setMessage(report?.sample === sample && Object.values(report.days).some(day => day[answer]) ? "saved" : "failed");
  }
  if (message === "saved") return <p role="status">{saved}</p>;
  return <fieldset>
    <legend className="font-semibold">{question}</legend>
    <p className="mt-1 text-xs">{note}</p>
    <div className="mt-2 grid grid-cols-3 gap-2">
      {answers.map((answer, index) => <button key={answer} type="button"
        className="min-h-11 rounded-xl border border-[var(--room-border)]" onClick={() => choose(answer)}>{[yes, no, unsure][index]}</button>)}
    </div>
    {message && <p role="status">{failed}</p>}
  </fieldset>;
}

export function RoomStorePanel({ store }: { store: ReturnType<typeof useRoomStore> }) {
  const { language, t } = useLanguage();
  const [title, test, restore, pending, cancelled, empty, failed] = copy[language];
  const [description, noPrice, checkPrice] = details[language];
  const [sample, setSample] = useState(priceStudy);
  useEffect(() => {
    const check = () => setSample(priceStudy());
    window.addEventListener("storage", check);
    window.addEventListener("hint:identity-changed", check);
    return () => {
      window.removeEventListener("storage", check);
      window.removeEventListener("hint:identity-changed", check);
    };
  }, []);
  const visible = !!store.product && !store.product.owned && !store.product.catalogUnavailable;
  useEffect(() => {
    if (visible) recordBetaEvent("offer_view");
  }, [visible]);
  if (store.product?.owned || (!store.product && !sample)) return null;
  return <section className="mt-4 rounded-2xl border border-[var(--room-border)] p-3 text-sm text-[var(--room-ink)]">
    <h3 className="font-serif text-lg">{title}</h3>
    <p>{description}</p>
    <div className="my-2 grid grid-cols-2 gap-3">
      {GARDEN_STYLES.map(({ id }) => <div key={id}>
        <div className="mb-1 flex h-20 items-end justify-end rounded-xl p-2" style={{ background: `var(--tarot-room-${id}-surface)` }}>
          <span role="img" aria-label={lockedLabel[language]} className="rounded-full bg-[var(--room-control)] p-1.5 text-[var(--room-accent)]">
            <Lock size={14} aria-hidden="true" />
          </span>
        </div>
        {t(`tarot.background.${id}.label`)}
      </div>)}
    </div>
    {store.product ? <>
      {store.product.catalogUnavailable ? <>
        <p>{noPrice}</p>
        <button type="button" className="min-h-11 w-full rounded-xl border border-[var(--room-border)]" disabled={store.busy} onClick={store.refresh}>{checkPrice}</button>
      </> : <button type="button" className="min-h-11 w-full tarot-room-primary rounded-xl font-semibold"
        disabled={store.busy || store.notice === "pending"} onClick={store.purchase}>
        {test} · {store.product.price}
      </button>}
      <button type="button" className="min-h-11 w-full underline" disabled={store.busy} onClick={store.restore}>{restore}</button>
      {store.notice && <p role="status">{{ pending, cancelled, empty, failed }[store.notice]}</p>}
    </> : sample && <PriceQuestion key={sample} sample={sample} />}
  </section>;
}
