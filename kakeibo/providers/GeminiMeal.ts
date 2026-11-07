/**
 * 食事の推定に使う Gemini 呼び出し。仕様は docs/meal-nutrition-spec.md §5・§6。
 *
 * 1. `buildDishGuide` / `dishesFromParsed` … 写真の振り分け（PhotoAnalysis）のうち料理の部分
 * 2. `matchReceiptItems` … 料理とレシートの品目を対応付ける（構造化出力・テキストのみ）
 * 3. `lookupNutrition`   … 栄養を求める。チェーン店のメニュー・商品は **Google 検索 grounding** で
 *                          公式の栄養表示を引く。grounding と構造化出力は併用できないモデルがあるので、
 *                          grounding の呼び出しでは JSON を本文で返させて読む
 */

import {
  CancelledError, RECEIPT_ITEM_SCHEMA, ReceiptData, buildPhotoPrompt, parseJson, receiptsFromParsed,
} from './AIProvider';
import { callGemini, callGeminiDetailed, fillMissingItems } from './GeminiProvider';
import { NUTRIENTS, NUTRIENT_KEYS, Nutrients, sanitizeNutrients } from '../services/Nutrients';
import { TableFood, findTableFood, kcalAgrees, tableSourceLabel } from '../services/FoodTable';

export type DishKind = 'eat_out' | 'packaged' | 'home';
export type Eater    = 'photographer' | 'partner' | 'both' | 'unknown';

/** 料理に使った在庫の食材と量 */
export interface UsedItem {
  /** DishContext.inventory の index */
  index:   number;
  /** 個数で数える品目なら食べた個数 */
  pieces?: number;
  /** 個数で数えない品目なら、残りに対して使った割合（0〜1） */
  ratio?:  number;
}

export interface IdentifiedDish {
  name:       string;
  kind:       DishKind;
  /** 一人前か、取り分ける料理（焼肉・寿司・鍋・大皿）か */
  shared:     boolean;
  /** 写っている一人前の数（同じ料理が 2 つなら 2） */
  count:      number;
  eater:      Eater;
  confidence: 'high' | 'medium' | 'low';
  /** 自炊・家で食べた商品のとき、在庫のどれを使ったか */
  used:       UsedItem[];
  /** 在庫のうち、どれなのか見分けられない候補（2 つ以上のときだけ）。ユーザーに後で選んでもらう */
  choices:    number[];
  /** 写真から見積もった、食べた分の量（g）。見積もれなければ undefined */
  grams?:     number;
  /** 写っている栄養成分表示から読んだ、食べた分のエネルギー（kcal）。読めなければ undefined */
  labelKcal?: number;
  /** 見えている具材・トッピング・サイズのメモ（栄養の推定に添える）。無ければ undefined */
  details?:   string;
}

/** 在庫の 1 品（写真の料理・食品と突き合わせる候補） */
export interface InventoryLine {
  index:   number;
  name:    string;
  store:   string;
  /** 'M/D' */
  bought:  string;
  storage: string;
  /** 「残り 4 本」「残り 60%」など */
  remain:  string;
}

export interface DishContext {
  photographer: string;
  partner:      string | null;
  /** 似た状況の手修正（「焼肉では夫:妻 = 6:4 に直されることが多い」など）の要約 */
  corrections:  string[];
  /** 家にある食材・商品の候補（冷蔵・冷凍・常温のうち、まだ残っていて日持ちの範囲内のもの） */
  inventory:    InventoryLine[];
}

const DISH_ITEM_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name:       { type: 'STRING' },
    kind:       { type: 'STRING', enum: ['eat_out', 'packaged', 'home'] },
    shared:     { type: 'BOOLEAN' },
    count:      { type: 'NUMBER' },
    eater:      { type: 'STRING', enum: ['photographer', 'partner', 'both', 'unknown'] },
    confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
    used: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          item:   { type: 'NUMBER' },
          pieces: { type: 'NUMBER' },
          ratio:  { type: 'NUMBER' },
        },
        required: ['item'],
      },
    },
    choices: { type: 'ARRAY', items: { type: 'NUMBER' } },
    grams:     { type: 'NUMBER' },
    labelKcal: { type: 'NUMBER' },
    details:   { type: 'STRING' },
  },
  required: ['name', 'kind', 'shared', 'count', 'eater', 'confidence'],
  propertyOrdering: ['name', 'kind', 'shared', 'count', 'eater', 'confidence', 'used', 'choices', 'grams', 'labelKcal', 'details'],
};

/** 料理の各項目の説明（写真の振り分けのプロンプトに入れる） */
export function buildDishGuide(ctx: DishContext): string {
  const people = ctx.partner
    ? `この写真を撮ったのは「${ctx.photographer}」。一緒に食べる可能性があるのは「${ctx.partner}」。`
    : `この写真を撮ったのは「${ctx.photographer}」。`;
  const corrections = ctx.corrections.length > 0
    ? `\n過去の手修正の傾向（分け方の参考にする）:\n${ctx.corrections.map((c) => `- ${c}`).join('\n')}\n`
    : '';
  const inventory = ctx.inventory.length > 0
    ? `\n家にある食材・商品（買った物の記録。index: 品名 / 店 / 買った日 / 保存 / 残り）:\n${
      ctx.inventory.map((i) => `${i.index}: ${i.name} / ${i.store} / ${i.bought} / ${i.storage} / ${i.remain}`).join('\n')}\n`
    : '';
  return `${people}
${corrections}${inventory}
写真に写っている料理・食品ごとに 1 つ:
- name: 料理名。日本語で書く（外国の商品はパッケージのカタカナ表記か、日本語の一般名。例: Butter waffles → バターワッフル）。
  **見えているトッピング・具材・サイズを名前に含める**（「ラーメン」ではなく「チャーシュー麺 大盛」「味玉ねぎラーメン」、「カレー」ではなく「カツカレー」）。
  一般名に丸めるのは具材が見えないときだけ。チェーン店のメニューと分かる場合は公式のメニュー名に近い名前（例: 牛丼 並盛）。家にある商品と分かれば、その品名
- details: 栄養の推定に役立つ見た目のメモ（具材の種類と量、麺・ご飯の量の多さ、スープの濃さ、揚げ物か、器の大きさなど）を 1〜2 文。無ければ省略
- kind: eat_out（飲食店の料理）/ packaged（コンビニ・スーパーの弁当・パン・菓子・飲料・アイスなどの商品）/ home（家で作った料理）
- shared: 焼肉・寿司の盛り合わせ・鍋・大皿料理など、一品で完結せず取り分けて食べるものは true。一人前の料理は false
- count: 同じ一人前の料理がいくつ写っているか（取り分ける料理は 1）
- eater: 誰が食べるか。photographer（撮った人）/ partner（相手）/ both（二人で分ける）/ unknown（判断できない）
  - 一人前の料理が 1 つだけなら photographer
  - 取り分ける料理は both
  - 一人前の料理が人数分あって、どちらの分か写真から判断できなければ unknown
- confidence: 料理の判別の確からしさ。何の料理か分からなければ low
- used: 家で作った料理・家で食べた商品のとき、上の「家にある食材・商品」のどれを使ったか（item に index）。
  個数で数える商品は食べた個数を pieces に、それ以外は残りのうち使った割合を ratio（0〜1）に入れる。
  写真から量を見積もり、残りの量を超えないようにする。飲食店の料理なら空配列
- choices: 家にある食材・商品のうち、**同じ種類の候補が複数あってどれなのか写真から見分けられない**とき、
  その候補の index を全部入れる（例: 冷凍からあげが 2 種類あるとき）。見分けられる・候補が 1 つなら空配列。
  見分けられないときも used には最も可能性の高いものを入れておく

- grams: **1 つ分（count が 2 以上なら 1 つあたり）**の量を g で見積もる。一緒に写っている物（箸・手・食器・包装・キーボードなど）の大きさを手がかりにする。
  個包装の菓子は 1 袋の中身の量（例: 個包装のワッフル 1 枚なら 20〜30g）。見積もれなければ省略
- labelKcal: 包装の栄養成分表示（裏の表や、表の「1 個あたり ○kcal」の表示）が写っていて読めれば、**1 つ分（grams の量）**のエネルギー（kcal）。
  表示が「100g あたり」「1 食（15g）あたり」なら、grams の量に換算する。読めなければ省略（推測で入れない）

食べ物以外（食器・調味料の容器・メニュー表）は含めない。料理・食品が写っていなければ dishes は空配列。`;
}

/** 写真の振り分けの出力スキーマ（レシートと料理の両方を受ける） */
export function photoSchema(receiptItemSchema: object): object {
  return {
    type: 'OBJECT',
    properties: {
      receipts: { type: 'ARRAY', items: receiptItemSchema },
      dishes:   { type: 'ARRAY', items: DISH_ITEM_SCHEMA },
    },
    required: ['receipts', 'dishes'],
  };
}

/** モデルが返した料理を整える */
export function dishesFromParsed(parsed: any, inventorySize: number): IdentifiedDish[] {
  const list: any[] = Array.isArray(parsed?.dishes) ? parsed.dishes : [];
  const validIndex = (n: unknown) => Number.isInteger(Number(n)) && Number(n) >= 0 && Number(n) < inventorySize;
  return list
    .map((d): IdentifiedDish => ({
      name:       String(d?.name ?? '').trim(),
      kind:       ['eat_out', 'packaged', 'home'].includes(d?.kind) ? d.kind : 'eat_out',
      shared:     d?.shared === true,
      count:      Math.max(1, Math.round(Number(d?.count) || 1)),
      eater:      ['photographer', 'partner', 'both', 'unknown'].includes(d?.eater) ? d.eater : 'unknown',
      confidence: ['high', 'medium', 'low'].includes(d?.confidence) ? d.confidence : 'low',
      used: (Array.isArray(d?.used) ? d.used : [])
        .filter((u: any) => validIndex(u?.item))
        .map((u: any): UsedItem => ({
          index:  Number(u.item),
          pieces: Number(u?.pieces) > 0 ? Number(u.pieces) : undefined,
          ratio:  Number(u?.ratio) > 0 ? Math.min(1, Number(u.ratio)) : undefined,
        })),
      choices: [...new Set<number>((Array.isArray(d?.choices) ? d.choices : []).filter(validIndex).map(Number))],
      grams:     Number(d?.grams) > 0 ? Number(d.grams) : undefined,
      labelKcal: Number(d?.labelKcal) > 0 ? Number(d.labelKcal) : undefined,
      details:   String(d?.details ?? '').trim() || undefined,
    }))
    .map((d) => ({ ...d, choices: d.choices.length >= 2 ? d.choices : [] }))
    .filter((d) => d.name.length > 0);
}

export interface PhotoAnalysis {
  receipts: ReceiptData[];
  dishes:   IdentifiedDish[];
}

/**
 * 撮った写真をレシートと料理・食品に振り分けて読む（両方写っていれば両方）。
 * 1 回目は軽いモデルで全部を読む（レシートの小さい文字のために高解像度）。料理・食品が写っていたときだけ、
 * 上位モデルで料理を読み直す（具材・サイズの見分けは上位モデルが得意）。読み直せなければ 1 回目の料理を使う。
 * v2.16.0 は 1 回目から上位モデルにしていて、返事の遅さ・混み合いでレシートの読み取りまで失敗していた。
 */
export async function analyzePhoto(
  imageBase64: string,
  categories: string[],
  ctx: DishContext,
  signal?: AbortSignal,
): Promise<PhotoAnalysis> {
  const raw = await callGemini(
    [
      { text: buildPhotoPrompt(categories, buildDishGuide(ctx)) },
      { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
    ],
    { schema: photoSchema(RECEIPT_ITEM_SCHEMA), highRes: true, signal },
  );
  const parsed = parseJson(raw);
  const firstDishes = dishesFromParsed(parsed, ctx.inventory.length);
  const firstReceipts = receiptsFromParsed({ receipts: Array.isArray(parsed?.receipts) ? parsed.receipts : [] }, raw, categories);
  // 品目が空のレシートの読み直しと料理の読み直しは互いに関係ないので並べて行う
  const [receipts, dishes] = await Promise.all([
    fillMissingItems(imageBase64, firstReceipts, signal),
    firstDishes.length > 0 ? refineDishes(imageBase64, ctx, signal).then((d) => d ?? firstDishes) : Promise.resolve(firstDishes),
  ]);
  return { receipts, dishes };
}

/** 料理・食品だけを上位モデルで読み直す。読めない・料理が無いと言われたら null（1 回目の結果を使う） */
async function refineDishes(imageBase64: string, ctx: DishContext, signal?: AbortSignal): Promise<IdentifiedDish[] | null> {
  try {
    const raw = await callGemini(
      [
        { text: `あなたは食事記録のアシスタントです。写真に写っている料理・食品を読み取り、JSONのみを返してください。説明文・コードブロック記号・前後のテキストは一切不要です。
レシート・メニュー表・値札・伝票は含めない。

# dishes の書き方

${buildDishGuide(ctx)}` },
        { inline_data: { mime_type: 'image/jpeg', data: imageBase64 } },
      ],
      // 料理は既定の解像度で足りる。上位モデルだけを試す（軽いモデルの読み直しは 1 回目と同じなので無駄）
      { schema: DISHES_SCHEMA, highRes: false, signal, quality: true, maxModels: 2 },
    );
    const dishes = dishesFromParsed(parseJson(raw), ctx.inventory.length);
    return dishes.length > 0 ? dishes : null;
  } catch (e) {
    if (e instanceof CancelledError) throw e;
    console.warn('[Meal] 料理の読み直しができなかったため、1 回目の結果を使う:', e instanceof Error ? e.message : e);
    return null;
  }
}

const DISHES_SCHEMA = {
  type: 'OBJECT',
  properties: { dishes: { type: 'ARRAY', items: DISH_ITEM_SCHEMA } },
  required: ['dishes'],
};

export interface FoodQuery {
  name:  string;
  /** 外食のチェーン名（店頭の商品なら空） */
  chain: string;
  kind:  DishKind | 'ingredient';
  /** レシートの内容量（「300g」「6本」など。分かれば） */
  content: string;
}

export interface FoodNutrition {
  nutrients: Nutrients;
  /**
   * 値の単位。piece = 複数入りの商品の 1 個（1 本）あたり / package = 1 パック・1 個売りの商品・一人前あたり /
   * per100g = 100g あたり（量り売りの食材）。食べた量を掛けるのはアプリ側で行う
   */
  basis:     'piece' | 'package' | 'per100g';
  official:  boolean;
  /** 量り売りの食材で、同梱の成分表の値を使った（そのときの出どころ。sources に残す） */
  tableSource?: string;
}

/** 成分表の書き方の食品名を答えさせる指示（「鶏もも肉」ではなく成分表の食品名の語で） */
const TABLE_NAME_GUIDE = '日本食品標準成分表（八訂）の食品名の書き方（成分表と同じ漢字・かなで、語を空白で区切る。例: 「にわとり 若どり もも 皮つき 生」「ぶた 大型種肉 ばら 脂身つき 生」「たまねぎ りん茎 生」「りょくとうもやし 生」「こいくちしょうゆ」「調合油」「こめ 水稲めし 精白米 うるち米」）';

/**
 * 食品データ（_foods）を作るための調査。商品・メニューは grounding で公式の栄養成分表示を探し、
 * 量り売りの食材は成分表の食品名を答えさせて同梱の成分表の値を使う（当たらなければ一般的な値の推定）。
 */
export async function researchFoods(
  queries: FoodQuery[],
  signal?: AbortSignal,
): Promise<{ results: FoodNutrition[]; sources: string[] }> {
  if (queries.length === 0) return { results: [], sources: [] };
  const list = queries
    .map((q, i) => `${i}: ${q.chain ? `「${q.chain}」の` : ''}「${q.name}」${q.content ? `（${q.content}）` : ''}`)
    .join('\n');
  const prompt = `次の食品の栄養成分を調べ、JSON のみを返してください（説明文は不要）。
- 市販の商品・飲食店のメニューは、Google 検索で**メーカー・店の公式の栄養成分表示**を探して使う。公式の値が見つからなければ一般的な値で推定し、official を false にする
  - 複数入りの商品（6 本入りのアイスなど）は 1 個（1 本）あたりの値にして basis を piece にする
  - 1 個売りの商品・1 パックで食べる商品・飲食店のメニューは、その 1 つ（一人前）あたりで basis を package にする
- 肉・魚・野菜など量り売りの食材は、100g あたりの一般的な値（日本食品標準成分表に相当する値）にして basis を per100g、official を false にする。
  あわせて table_name に、${TABLE_NAME_GUIDE}を入れる

${list}

返す形:
{"results":[{"index":0,"basis":"package","official":true,"nutrients":{"ENERC_KCAL":652,"PROT-":20.1, ...}},{"index":1,"basis":"per100g","official":false,"table_name":"にわとり 若どり もも 皮つき 生","nutrients":{...}}]}

nutrients のキーは次のとおり。値が分からないキーは null にする（0 と書かない）:
${NUTRIENT_LIST}`;
  const res = await callGeminiDetailed([{ text: prompt }], { highRes: false, signal, tools: [{ google_search: {} }] });
  const parsed = parseJson(res.text);
  const arr: any[] = Array.isArray(parsed?.results) ? parsed.results : [];
  const results = queries.map((_, i): FoodNutrition => {
    const hit = arr.find((r) => Number(r?.index) === i) ?? arr[i];
    const nutrients = sanitizeNutrients(hit?.nutrients);
    const basis = hit?.basis === 'per100g' ? 'per100g' : hit?.basis === 'piece' ? 'piece' : 'package';
    // 公式の表示が見つかったもの（100g あたりで表示しているハムなど）は、成分表の一般的な値で上書きしない
    const table = basis === 'per100g' && hit?.official !== true ? matchTable(hit?.table_name, nutrients['ENERC_KCAL']) : null;
    return table
      ? { nutrients: table.nutrients, basis, official: false, tableSource: tableSourceLabel(table) }
      : { nutrients, basis, official: hit?.official === true };
  });
  return { results, sources: res.sources };
}

/** 成分表の食品を引く。モデル自身の推定とエネルギーが大きく食い違えば、別の食品に当たったとみなして使わない */
function matchTable(tableName: unknown, modelKcal: number | null): TableFood | null {
  if (typeof tableName !== 'string' || !tableName.trim()) return null;
  const f = findTableFood(tableName);
  return f && kcalAgrees(modelKcal, f.nutrients['ENERC_KCAL']) ? f : null;
}

export interface ReceiptLine {
  index: number;
  name:  string;
  price: number;
}

/** 料理とレシートの品目を対応付ける。戻り値は料理の index → 品目の index（対応なしは null） */
export async function matchReceiptItems(
  store: string,
  dishes: string[],
  lines: ReceiptLine[],
  signal?: AbortSignal,
): Promise<(number | null)[]> {
  if (dishes.length === 0 || lines.length === 0) return dishes.map(() => null);
  const prompt = `店「${store}」で撮った料理の写真から読み取った料理名と、その店のレシートの品目があります。
各料理がどの品目にあたるかを対応付け、JSON のみを返してください。
- matches: 料理と同じ順に、対応する品目の index（対応する品目が無ければ -1）
- レシートの略称・半角カナも読み替えて判断する。セットメニューは主な料理に対応付ける

料理:
${dishes.map((d, i) => `${i}: ${d}`).join('\n')}

レシートの品目:
${lines.map((l) => `${l.index}: ${l.name}（${l.price}円）`).join('\n')}`;
  const raw = await callGemini([{ text: prompt }], {
    schema: {
      type: 'OBJECT',
      properties: { matches: { type: 'ARRAY', items: { type: 'NUMBER' } } },
      required: ['matches'],
    },
    highRes: false,
    signal,
  });
  const matches: unknown[] = parseJson(raw)?.matches ?? [];
  const valid = new Set(lines.map((l) => l.index));
  return dishes.map((_, i) => {
    const m = Number(matches[i]);
    return Number.isInteger(m) && valid.has(m) ? m : null;
  });
}

export interface NutritionQuery {
  /** 店名（自炊なら空） */
  store: string;
  name:  string;
  kind:  DishKind;
  /** 食べた量（「1 個」「1 パックの約 30%」など）。省略時は商品 1 個・一人前 */
  amount?: string;
  /** 写真から読んだ具材・サイズのメモ（推定の手がかり） */
  details?: string;
}

export interface NutritionResult {
  /** 一人前（商品は 1 個）あたり */
  nutrients: Nutrients;
  /** 公式の栄養表示が見つかった */
  official:  boolean;
  /** 同梱の成分表の値から求めた（自炊は食材ごとの成分表 × 量の合計）。そのときの出どころ */
  tableSources?: string[];
  /** 自炊: 作った量が何人前か（モデルの見積もり）。nutrients はその 1 人前（写真の 1 皿）の分 */
  batchServings?: number;
}

const NUTRIENT_LIST = NUTRIENTS.map((n) => `${n.key}（${n.label}・${n.unit}）`).join(', ');

/**
 * 栄養を求める。
 * - 飲食店・商品は grounding で公式の栄養表示を検索させる
 * - 自炊は検索しても公式値が無いので、写真を見て一般的な値で推定させる（grounding を使わない）
 */
export async function lookupNutrition(
  queries: NutritionQuery[],
  opts: { imageBase64?: string; signal?: AbortSignal } = {},
): Promise<{ results: NutritionResult[]; sources: string[] }> {
  if (queries.length === 0) return { results: [], sources: [] };
  const grounded = queries.some((q) => q.kind !== 'home');
  const hasHome = queries.some((q) => q.kind === 'home');

  const list = queries
    .map((q, i) => `${i}: ${q.store ? `店「${q.store}」の` : ''}「${q.name}」（${q.amount ?? (q.kind === 'packaged' ? '商品 1 個' : '一人前')}）${q.details ? ` 見た目: ${q.details}` : ''}`)
    .join('\n');
  const prompt = `次の食事の栄養成分を求め、JSON のみを返してください（説明文は不要）。
${grounded ? 'チェーン店のメニューや市販の商品は、Google 検索で**店・メーカーの公式の栄養成分表示**を探して、その値を使ってください。公式の値が見つからなければ一般的な値で推定し、official を false にしてください。' : '家で作った料理なので、写真と料理名から一般的な分量・値で推定し、official は false にしてください。'}
${hasHome ? `家で作った料理は、ingredients に使った食材と調味料（油・砂糖・しょうゆなども）を入れてください。name は${TABLE_NAME_GUIDE}にします。
家で作った料理の「使った食材」は、**作った量全体（鍋・フライパン全体）**に使った量です。写真の 1 皿は、その一部のことがあります（作り置き・家族の分も作ったとき）。
作った量が何人前か（写真の 1 皿の量で数えて何皿分か。1 皿だけ作ったなら 1）を batch_servings に入れ、
nutrients と ingredients の grams・kcal は**写真の 1 皿の分**（作った量全体 ÷ batch_servings）にしてください。使った食材が書かれていなければ batch_servings は 1。\n` : ''}
${list}

返す形:
{"results":[{"index":0,"official":true,"nutrients":{"ENERC_KCAL":652,"PROT-":20.1, ...}}${hasHome ? ',{"index":1,"official":false,"batch_servings":4,"nutrients":{...},"ingredients":[{"name":"にわとり 若どり もも 皮つき 生","grams":120,"kcal":228},{"name":"こいくちしょうゆ","grams":9,"kcal":7}]}' : ''}]}

nutrients のキーは次のとおり。値が分からないキーは null にする（0 と書かない）:
${NUTRIENT_LIST}`;

  const parts: object[] = [{ text: prompt }];
  if (opts.imageBase64 && !grounded) parts.push({ inline_data: { mime_type: 'image/jpeg', data: opts.imageBase64 } });

  const res = await callGeminiDetailed(parts, {
    highRes: false,
    signal:  opts.signal,
    ...(grounded ? { tools: [{ google_search: {} }] } : { schema: undefined }),
  });
  const parsed = parseJson(res.text);
  const arr: any[] = Array.isArray(parsed?.results) ? parsed.results : [];
  const results = queries.map((q, i): NutritionResult => {
    const hit = arr.find((r) => Number(r?.index) === i) ?? arr[i];
    const nutrients = sanitizeNutrients(hit?.nutrients);
    const table = q.kind === 'home' ? sumIngredients(hit?.ingredients, nutrients['ENERC_KCAL']) : null;
    const bs = Number(hit?.batch_servings);
    const batchServings = q.kind === 'home' ? (bs >= 1 && bs <= 20 ? Math.round(bs * 10) / 10 : 1) : undefined;
    if (table) return { nutrients: table.nutrients, official: false, tableSources: table.sources, batchServings };
    return { nutrients, official: grounded && hit?.official === true, batchServings };
  });
  return { results, sources: res.sources };
}

/** 少量の調味料（これ未満のグラム数）は成分表に当たらなくても無視する */
const MINOR_GRAMS = 5;

/**
 * 自炊の料理を、食材ごとの成分表 × グラム数の合計で求める。次のときは null（モデルの推定を使う）:
 * グラム数の読めない食材がある・少量の調味料でない食材が当たらない・食材ごとや合計のエネルギーが
 * モデル自身の推定と大きく食い違う（別の食品に当たった）。
 * 項目ごとに、少量の調味料でない食材で 1 つでも不明なら null（不明を少なく数えない）。少量の調味料の不明は無視する。
 */
function sumIngredients(raw: unknown, modelKcal: number | null): { nutrients: Nutrients; sources: string[] } | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const matched: { food: TableFood; grams: number }[] = [];
  for (const x of raw) {
    const name = typeof x?.name === 'string' ? x.name.trim() : '';
    const grams = typeof x?.grams === 'number' ? x.grams : parseFloat(String(x?.grams ?? ''));
    if (!name) continue;
    if (!Number.isFinite(grams) || grams < 0) return null;
    if (grams === 0) continue;
    const food = findTableFood(name);
    const kcal = food?.nutrients['ENERC_KCAL'];
    const modelItemKcal = typeof x?.kcal === 'number' ? x.kcal : null;
    if (food && kcalAgrees(modelItemKcal, kcal === null || kcal === undefined ? null : kcal * grams / 100)) {
      matched.push({ food, grams });
    } else if (grams >= MINOR_GRAMS) {
      return null;
    }
  }
  if (matched.length === 0) return null;
  const nutrients: Nutrients = {};
  for (const key of NUTRIENT_KEYS) {
    const unknownMain = matched.some((m) => m.food.nutrients[key] === null && m.grams >= MINOR_GRAMS);
    const known = matched.filter((m) => m.food.nutrients[key] !== null);
    nutrients[key] = unknownMain || known.length === 0 ? null
      : Math.round(known.reduce((s, m) => s + m.food.nutrients[key]! * m.grams / 100, 0) * 10_000) / 10_000;
  }
  if (!kcalAgrees(modelKcal, nutrients['ENERC_KCAL'])) return null;
  return {
    nutrients,
    sources: matched.filter((m) => m.food.id !== '-').map((m) => `${tableSourceLabel(m.food)} ${Math.round(m.grams)}g`),
  };
}
