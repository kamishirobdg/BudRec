/**
 * 1 枚の写真から 2 件以上読めたレシートを、確認なしで登録してよいか。
 * 明らかに問題ないときだけ通し、1 件でも怪しければ写真ごと「要確認」に回す。
 *
 * 登録済みのレシートとの重複は、シートを読む必要があるので呼び出し側（OcrWorker）で見る。
 */

import type { ExpenseRow } from './SheetsService';

/** 品目の合計と合計金額の差がこの割合までなら通す（外税の 8〜10% は収まる） */
const ITEM_SUM_TOLERANCE = 0.1;
/** これより古い日付は誤読とみなす */
const MAX_AGE_DAYS = 62;

/** 確認なしで登録できない理由。登録してよければ null */
export function autoRegisterBlocker(rows: ExpenseRow[], now: number = Date.now()): string | null {
  const today  = localDate(now);
  const oldest = localDate(now - MAX_AGE_DAYS * 86_400_000);
  const seen = new Set<string>();
  for (const r of rows) {
    const label = `${r.store.trim() || '店名なし'} ¥${r.amount}`;
    if (!r.store.trim() || !(r.amount > 0)) return `${label}: 店名か金額が読めていない`;
    if (!r.timePrinted) return `${label}: 日時が印字から取れていない`;
    // レシートの行は「YYYY/MM/DD HH:mm:ss」。比べる前に「-」に揃える（v2.19.0 ではこれが無く、全件「日付が未来」になっていた）
    const date = r.timestamp.slice(0, 10).replace(/\//g, '-');
    if (date > today)  return `${label}: 日付が未来`;
    if (date < oldest) return `${label}: 日付が古すぎる`;
    const items = r.items ?? [];
    if (items.length === 0) return `${label}: 品目がない`;
    const sum = items.reduce((s, it) => s + (Number.isFinite(it.price) ? it.price : 0), 0);
    if (Math.abs(sum - r.amount) > r.amount * ITEM_SUM_TOLERANCE) return `${label}: 品目の合計 ¥${sum} が合わない`;
    const key = `${normStore(r.store)}:${r.amount}`;
    if (seen.has(key)) return `${label}: 写真の中に同じ店・同じ金額がある`;
    seen.add(key);
  }
  return null;
}

/** 端末の日付（YYYY-MM-DD）。文字列の日付パースは Hermes で壊れるので数値から作る */
function localDate(epoch: number): string {
  const d = new Date(epoch);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function normStore(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/[\s・･\-_.,()（）]/g, '');
}
