// 碳費半量化計算（規格書伍）。只做算式，所有假設由使用者選擇並記錄。
import { CARBON_FEE } from './content.js';

export const METHODS = [
  { v: 'm1', label: '方法一：直接採用情境碳價', formula: '費率＝情境碳價（2010 年美元）× 通膨換算係數 × 匯率', limit: '情境碳價是模型為達成升溫目標所需的影子價格，與台灣碳費性質不同。' },
  { v: 'm2', label: '方法二：借用成長幅度', formula: '費率＝300 元 × 情境碳價(目標年) ÷ 情境碳價(基準年)', limit: '基準年情境碳價過低時倍數失真；基準年 2030 年等於假設台灣費率至 2030 年維持 300 元。' },
  { v: 'm3', label: '方法三：在地政策錨定', formula: '費率＝使用者依台灣政策目標與費率審議機制設定之各年費率', limit: '路徑依據須由使用者提供來源。' },
];

export function ngfsOptions(data) {
  const pairs = new Map();
  data.rows.forEach((r) => pairs.set(`${r.model}｜${r.region}`, { model: r.model, region: r.region }));
  return [...pairs.values()];
}

export function price(data, model, region, scenario, year) {
  const row = data.rows.find((r) => r.model === model && r.region === region && r.scenario === scenario);
  if (!row) return null;
  const v = row.values[String(year)];
  return v === undefined ? null : v;
}

function emissionAt(c, year) {
  const E = Number(c.emission);
  if (!E) return null;
  if (c.path === 'pct') {
    const p = Number(c.pct) / 100;
    const base = Number(c.emissionYear);
    if (!base || isNaN(p)) return null;
    return E * Math.pow(1 - p, Math.max(0, year - base));
  }
  if (c.path === 'custom') {
    const v = Number(c.customEmission?.[year]);
    return v || null;
  }
  return E;
}

function chargeable(c, E) {
  const leak = c.leakage === '是';
  const K = leak ? 0 : CARBON_FEE.K;
  const coef = leak && c.plan !== '無' ? CARBON_FEE.leakageCoef[c.period] ?? 1 : 1;
  return Math.max(0, E - K) * coef;
}

function planFactor(c) {
  if (c.plan === '無' || c.planFuture !== 'keep') return 1;
  return CARBON_FEE.rates[c.plan] / CARBON_FEE.rates.general;
}

// 回傳 { rate, fee, note }，rate 單位：新臺幣元／公噸
export function compute(c, data, scenarioKey, method, year) {
  let rate = null, note = '';
  if (method === 'm1') {
    const p = price(data, c.model, c.region, scenarioKey, year);
    const infl = Number(c.infl), fx = Number(c.fx);
    if (p === null) note = '參數庫無此情境數值';
    else if (!infl || !fx) note = '需填通膨換算係數與匯率';
    else { rate = p * infl * fx; if (p === 0) note = '此情境此年碳價為 0'; }
  } else if (method === 'm2') {
    const pb = price(data, c.model, c.region, scenarioKey, c.m2base);
    const p = price(data, c.model, c.region, scenarioKey, year);
    if (!c.m2base) note = '需選基準年';
    else if (pb === null || p === null) note = '參數庫無此情境數值';
    else if (pb === 0) note = '基準年情境碳價為 0，無法計算倍數';
    else { rate = CARBON_FEE.rates.general * (p / pb); if (p / pb > 20) note = `倍數 ${(p / pb).toFixed(1)}，可能因基準年碳價過低而失真`; }
  } else if (method === 'm3') {
    const v = Number(c.m3?.[scenarioKey]?.[year]);
    if (!v && v !== 0) note = '需填此年費率';
    else rate = v;
    if (c.m3?.[scenarioKey]?.[year] === undefined || c.m3?.[scenarioKey]?.[year] === '') { rate = null; note = '需填此年費率'; }
  }
  if (rate === null) return { rate: null, fee: null, note };
  rate = rate * planFactor(c);
  const E = emissionAt(c, year);
  if (E === null) return { rate, fee: null, note: note || '需填排放量' };
  return { rate, fee: chargeable(c, E) * rate, note };
}

export function draftText(st, scenName) {
  const c = st.s4.carbon;
  const m = METHODS.find((x) => x.v === c.chosen);
  if (!m) return '';
  const parts = [`碳費轉譯採${m.label.replace(/^方法.：/, '')}（${m.formula}）。`];
  if (c.chosen !== 'm3') parts.push(`情境碳價取自 NGFS 第五版長期情境（${c.model}，區域：${c.region}，單位 2010 年美元／公噸 CO2，下載日期 ${st._ngfsMeta?.downloaded || ''}）。`);
  if (c.chosen === 'm1') parts.push(`2010 年美元換算為當期幣值之係數為 ${c.infl}（來源：${c.inflSource || '未填'}），匯率採 ${c.fx}（取值日期 ${c.fxDate || '未填'}）。`);
  if (c.chosen === 'm2') parts.push(`成長幅度之基準年為 ${c.m2base} 年${c.m2base === '2030' ? '，即假設台灣碳費費率至 2030 年維持每公噸 300 元' : ''}；選擇理由：${c.m2baseReason || '未填'}。`);
  if (c.chosen === 'm3') parts.push(`在地費率路徑依據：${c.m3source || '未填'}。`);
  parts.push(`排放量路徑假設為${{ flat: '維持基準排放量', pct: `每年減少 ${c.pct}%`, custom: '自訂各年排放量' }[c.path] || '未填'}；${c.leakage === '是' ? '屬高碳洩漏風險事業' : '非屬高碳洩漏風險事業'}${c.plan !== '無' ? `，適用自主減量計畫優惠費率 ${c.plan}，未來年度${c.planFuture === 'keep' ? '假設維持優惠比例' : '假設改按一般費率計算'}（理由：${c.planReason || '未填'}）` : ''}。`);
  parts.push(`採用此方法之理由：${c.chosenReason || '未填'}。`);
  return parts.join('');
}
