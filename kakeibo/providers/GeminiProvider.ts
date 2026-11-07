import axios from 'axios';
import {
  AIProvider,
  CancelledError,
  QuotaExceededError,
  EMAIL_RECEIPT_SCHEMA,
  ITEM_FIELDS_GUIDE,
  RECEIPT_LINE_ITEMS_SCHEMA,
  RECEIPT_LIST_SCHEMA,
  ReceiptData,
  ReceiptItem,
  buildReceiptPrompt,
  buildEmailPrompt,
  parseJson,
  parseReceiptItems,
  parseReceiptList,
  parseReceiptResponse,
} from './AIProvider';
import { classifyQuotaError, quotaRetryAt } from './geminiQuota';
import {
  invalidateModelCache,
  resolveModel,
  shouldTryAnotherModel,
} from './geminiModels';
import { proxyRequest } from './geminiProxy';

// API キーはアプリに持たせない（APK から取り出せるため）。Gemini は中継（geminiProxy）経由で呼ぶ（2026-11）
// モデル名は固定しない。ListModels で「今このキーで使えるモデル」を解決する。
// （実測: gemini-2.0-flash はこのキーでは無料枠 0 で 429 になる）
const pathFor = (model: string) => `/v1beta/models/${model}:generateContent`;

export const geminiProvider: AIProvider = {
  name: 'gemini',

  async extractReceipts(
    imageBase64: string,
    categories: string[],
    signal?: AbortSignal,
  ): Promise<ReceiptData[]> {
    const prompt = buildReceiptPrompt(categories);
    const parts = [
      { text: prompt },
      { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
    ];
    const raw = await callGemini(parts, { schema: RECEIPT_LIST_SCHEMA, highRes: true, signal });
    return fillMissingItems(imageBase64, parseReceiptList(raw, categories), signal);
  },

  async extractEmail(emailText: string, categories: string[]): Promise<ReceiptData> {
    const prompt = buildEmailPrompt(categories);
    const parts = [{ text: `${prompt}\n\n--- メール本文 ---\n${emailText}` }];
    // テキストだけなので解像度指定は要らない
    const raw = await callGemini(parts, { schema: EMAIL_RECEIPT_SCHEMA, highRes: false });
    return parseReceiptResponse(raw, categories);
  },
};

const FILL_ITEMS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    receipts: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { index: { type: 'NUMBER' }, items: RECEIPT_LINE_ITEMS_SCHEMA },
        required: ['index', 'items'],
        propertyOrdering: ['index', 'items'],
      },
    },
  },
  required: ['receipts'],
};

/**
 * 合計金額は読めたのに品目が空のレシートだけ、上位モデルで品目を読み直す（1 回だけ）。
 * 軽いモデルは、1 枚に何枚も並べたレシートで品目を省くことがあり、メモ欄・品目のシートが空になっていた（2026-11-07 実機）。
 * 読み直せなければ元のまま返す（レシートの登録は止めない）。
 */
export async function fillMissingItems(
  imageBase64: string,
  receipts: ReceiptData[],
  signal?: AbortSignal,
): Promise<ReceiptData[]> {
  const targets = receipts
    .map((r, index) => ({ r, index }))
    .filter(({ r }) => r.amount > 0 && !(r.items && r.items.length > 0));
  if (targets.length === 0) return receipts;

  const list = targets
    .map(({ r, index }) => `- index ${index}: ${r.store || '(店名不明)'} / 合計 ${r.amount} 円${r.date ? ` / ${r.date}` : ''}${r.time ? ` ${r.time}` : ''} / servings ${r.servings ?? 0}`)
    .join('\n');
  try {
    const raw = await callGemini(
      [
        { text: `あなたはレシートOCRアシスタントです。写真に写っているレシートのうち、下に挙げたものについて、印字された購入品をすべて読み取り、JSONのみを返してください。説明文・コードブロック記号・前後のテキストは一切不要です。

対象のレシート（店名と合計金額で見分ける。index は返すときにそのまま使う）:
${list}

- receipts: 対象のレシートごとに {"index": 上の index, "items": [...]} を 1 つ
- items: そのレシートに印字された購入品を上から順にすべて。小計・合計・税・お預り・お釣り・ポイントは入れない。品目の行が読めなければ空配列
${ITEM_FIELDS_GUIDE}` },
        { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
      ],
      // 1 回目（軽いモデル）が省いたものなので上位モデルを先に試す
      { schema: FILL_ITEMS_SCHEMA, highRes: true, signal, quality: true, maxModels: 2 },
    );
    const parsed = parseJson(raw);
    const found = new Map<number, ReceiptItem[]>();
    for (const e of Array.isArray(parsed?.receipts) ? parsed.receipts : []) {
      const index = Number(e?.index);
      if (!targets.some((t) => t.index === index)) continue;
      const items = parseReceiptItems(e?.items);
      if (items.length > 0) found.set(index, items);
    }
    return receipts.map((r, i) => (found.has(i) ? { ...r, items: found.get(i) } : r));
  } catch (e) {
    if (e instanceof CancelledError) throw e;
    console.warn('[OCR] 品目の読み直しができなかったため、品目なしで登録する:', e instanceof Error ? e.message : e);
    return receipts;
  }
}

export interface CallOptions {
  /** responseSchema に渡す出力スキーマ。形式崩れと項目欠落を防ぐ（tools と併用しない） */
  schema?:  object;
  /** 画像を高解像度で処理させる（小さい文字・複数レシート対策） */
  highRes:  boolean;
  signal?:  AbortSignal;
  /** Google 検索 grounding（`[{ google_search: {} }]`）。構造化出力と併用できないモデルがあるので schema は付けない */
  tools?:   object[];
  /** 精度を優先して上位モデル（flash）を先に使う（料理の写真の読み直し）。枠切れなら次の候補に移る */
  quality?: boolean;
  /** 試すモデルの数の上限（既定 3）。料理の読み直しは上位モデルだけを試し、駄目なら軽いモデルの結果を使う */
  maxModels?: number;
}

/**
 * Gemini API 呼び出し共通処理。parts はモデルに渡すコンテンツ配列。
 * 戻り値はモデルの生テキスト（パースは呼び出し側で行う。画像は複数件、メールは 1 件）。
 *
 * 日単位の無料枠を全モデルで使い切ったら QuotaExceededError を投げる（呼び出し側は推定待ちにする）。
 */
export interface GeminiResult {
  text:    string;
  /** grounding で参照したページの URL（grounding を使わなければ空） */
  sources: string[];
}

/** 生テキストだけ欲しい場合 */
export async function callGemini(parts: object[], opts: CallOptions): Promise<string> {
  return (await callGeminiDetailed(parts, opts)).text;
}

export async function callGeminiDetailed(parts: object[], opts: CallOptions): Promise<GeminiResult> {
  const { signal } = opts;
  const throwIfCancelled = () => {
    if (signal?.aborted) throw new CancelledError();
  };

  // 高解像度指定に対応しないモデルに当たったら false に落として以降は既定解像度で通す
  let highRes = opts.highRes;

  const send = async (model: string): Promise<GeminiResult> => {
    try {
      return await postToModel(model, parts, opts, highRes, signal);
    } catch (e) {
      if (!highRes || !isUnsupportedConfigError(e)) throw e;
      console.warn(`[Gemini] ${model} は mediaResolution 非対応。既定の解像度で再試行します`);
      highRes = false;
      return postToModel(model, parts, opts, false, signal);
    }
  };

  // 分単位の枠切れは、指定の待ち時間だけ待って同じモデルで 1 回だけ送り直す
  const sendWithMinuteRetry = async (model: string): Promise<GeminiResult> => {
    try {
      return await send(model);
    } catch (e) {
      const q = classifyQuotaError(e);
      if (q?.scope !== 'minute' || (q.retryDelayMs ?? 0) > 60_000) throw e;
      console.warn(`[Gemini] ${model} の分単位の枠切れ。${q.retryDelayMs ?? 10_000}ms 待って再送します`);
      await abortableSleep(q.retryDelayMs ?? 10_000, signal);
      return send(model);
    }
  };

  // 無料枠切れ（429）やモデル消滅（404）のときは、そのモデルを外して選び直す。
  // 世代が古いモデルは無料枠が枯れていることがあるので、最大 3 モデルまで試す。
  const tried: string[] = [];
  let lastError: unknown = null;

  for (let attempt = 0; attempt < (opts.maxModels ?? 3); attempt++) {
    // モデルを乗り換える前に毎回見る。1 モデルあたり最大 60 秒かかるので、
    // ここで見ないとキャンセルしても次のモデルを試し始めてしまう
    throwIfCancelled();

    let model: string;
    try {
      model = await resolveModel({ exclude: tried, force: attempt > 0, prefer: opts.quality ? 'quality' : 'cost' });
    } catch (e) {
      throw toReadableError(lastError ?? e);
    }
    if (tried.includes(model)) break; // 候補が尽きた
    tried.push(model);

    try {
      return await sendWithMinuteRetry(model);
    } catch (e) {
      if (isCancellation(e)) throw new CancelledError();
      lastError = e;
      if (!shouldTryAnotherModel(e)) throw toReadableError(e);
      console.warn(`[Gemini] ${model} が使えないため別のモデルを試します`);
      await invalidateModelCache();
    }
  }

  throwIfCancelled();
  // どのモデルも枠切れだった。失敗にせず、枠が戻ってから処理し直してもらう
  const quota = classifyQuotaError(lastError);
  if (quota) {
    toReadableError(lastError); // 本文をログに残す
    throw new QuotaExceededError(quotaRetryAt(quota));
  }
  throw toReadableError(lastError ?? new Error('Gemini の呼び出しに失敗しました'));
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new CancelledError()); return; }
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
    const onAbort = () => { clearTimeout(timer); reject(new CancelledError()); };
    signal?.addEventListener('abort', onAbort);
  });
}

/** axios の中断か（signal.abort による） */
function isCancellation(e: unknown): boolean {
  return e instanceof CancelledError || axios.isCancel(e);
}

async function postToModel(
  model: string,
  parts: object[],
  opts: CallOptions,
  highRes: boolean,
  signal?: AbortSignal,
): Promise<GeminiResult> {
  const res = await proxyRequest<any>(pathFor(model), {
    method: 'POST',
    data: {
      contents: [{ parts }],
      ...(opts.tools ? { tools: opts.tools } : {}),
      generationConfig: {
        temperature:      0.1,
        // 出力の形を固定する。パース失敗と項目の欠落が消える
        ...(opts.schema ? { responseMimeType: 'application/json', responseSchema: opts.schema } : {}),
        // レシートの小さい文字を落とさないよう解像度を上げる。
        // 複数枚を 1 枚に収めた画像では、既定のままだと縮小されて読めない
        ...(highRes ? { mediaResolution: 'MEDIA_RESOLUTION_HIGH' } : {}),
      },
    },
    timeout: 60_000,
    signal,
  });

  const candidate = res.data?.candidates?.[0];
  // grounding を使うと本文が複数の part に分かれて返ることがある
  const text: string = (candidate?.content?.parts ?? [])
    .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
    .join('');
  if (!text) throw new Error('Gemini から空の応答が返されました');

  const sources: string[] = (candidate?.groundingMetadata?.groundingChunks ?? [])
    .map((c: any) => String(c?.web?.uri ?? ''))
    .filter((u: string) => u.length > 0);
  return { text, sources };
}

/**
 * generationConfig のフィールドに対応していないモデルだったか。
 * mediaResolution は比較的新しいので、古い世代のモデルに当たると 400 で弾かれる。
 */
function isUnsupportedConfigError(e: unknown): boolean {
  if (!axios.isAxiosError(e) || e.response?.status !== 400) return false;
  const msg = String((e.response?.data as any)?.error?.message ?? '').toLowerCase();
  return msg.includes('mediaresolution')
    || msg.includes('media_resolution')
    || msg.includes('unknown name');
}

/** API のエラー本文をそのままユーザーに見せられる形にする */
function toReadableError(e: unknown): Error {
  if (axios.isAxiosError(e) && e.response) {
    console.error('[Gemini] HTTP', e.response.status, JSON.stringify(e.response.data));
    const apiMsg = (e.response.data as any)?.error?.message;
    if (apiMsg) return new Error(`Gemini API ${e.response.status}: ${apiMsg}`);
  }
  return e instanceof Error ? e : new Error(String(e));
}
