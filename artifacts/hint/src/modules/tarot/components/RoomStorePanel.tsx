import { useEffect } from "react";
import { recordBetaEvent } from "../../../lib/betaReport";
import { useLanguage } from "../../../lib/i18n";
import type { useRoomStore } from "../logic/useRoomStore";

const copy = {
  en: ["Night Garden", "Test purchase · One time", "Restore purchases", "Waiting for approval", "Purchase cancelled", "No purchase found", "Could not confirm the purchase. Try again."],
  zh: ["夜花园", "测试购买 · 一次性", "恢复购买", "等待批准", "已取消购买", "未找到购买记录", "无法确认购买，请重试。"],
  es: ["Jardín nocturno", "Compra de prueba · Pago único", "Restaurar compras", "Pendiente de aprobación", "Compra cancelada", "No se encontraron compras", "No se pudo confirmar la compra. Vuelve a intentarlo."],
  ja: ["夜の庭", "テスト購入 · 買い切り", "購入を復元", "承認待ち", "購入をキャンセルしました", "購入履歴がありません", "購入を確認できません。再試行してください。"],
  ko: ["밤의 정원", "테스트 구매 · 일회성", "구매 복원", "승인 대기 중", "구매 취소됨", "구매 내역이 없어요", "구매를 확인할 수 없어요. 다시 시도하세요."],
} as const;

export function RoomStorePanel({ store }: { store: ReturnType<typeof useRoomStore> }) {
  const { language, t } = useLanguage();
  const [title, test, restore, pending, cancelled, empty, failed] = copy[language];
  const visible = !!store.product && !store.product.owned;
  useEffect(() => {
    if (visible) recordBetaEvent("offer_view");
  }, [visible]);
  if (!store.product || store.product.owned) return null;
  return <section className="mt-4 rounded-2xl border border-white/50 p-3 text-sm text-[var(--room-ink)]">
    <h3 className="font-serif text-lg">{title}</h3>
    <div className="my-2 grid grid-cols-2 gap-3">
      {(["wisteria", "lotus"] as const).map(id => <div key={id}>
        <div className="mb-1 h-20 rounded-xl" style={{ background: `var(--tarot-room-${id}-surface)` }} />
        {t(`tarot.background.${id}.label`)}
      </div>)}
    </div>
    <button type="button" className="min-h-11 w-full rounded-xl border font-semibold" disabled={store.busy || store.notice === "pending"} onClick={store.purchase}>{test} · {store.product.price}</button>
    <button type="button" className="min-h-11 w-full underline" disabled={store.busy} onClick={store.restore}>{restore}</button>
    {store.notice && <p role="status">{{ pending, cancelled, empty, failed }[store.notice]}</p>}
  </section>;
}
