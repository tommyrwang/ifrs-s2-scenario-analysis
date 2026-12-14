// 驗證與提醒規則（規格書肆）。所有判斷只產生建議或提醒，不代使用者決定。
import { SCENARIOS, WARMING_BAND, RISK_TYPES, ASSUMPTION_CATS } from './content.js';

const filled = (v) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && String(v).trim() !== '');
export const libOf = (sc) => SCENARIOS.find((x) => x.id === sc.libId);
export const scenName = (sc) => (sc.libId === 'custom' ? (sc.customName || '自訂情境') : (libOf(sc)?.name || '未選情境'));

// 步驟三分流
export function triage(v) {
  if (v.override) return v.override;
  if (!v.impact || !v.uncert) return '';
  if (v.impact === '低') return '不納入';
  return v.uncert === '高' ? '關鍵不確定性' : '共同假設';
}
export function systemTriage(v) {
  if (!v.impact || !v.uncert) return '';
  if (v.impact === '低') return '不納入';
  return v.uncert === '高' ? '關鍵不確定性' : '共同假設';
}

export const selectedRisks = (st) => st.s2.items.filter((i) => i.selected);
export const keyVars = (st) => st.s3.vars.filter((v) => triage(v) === '關鍵不確定性');
export const commonVars = (st) => st.s3.vars.filter((v) => triage(v) === '共同假設');

// 步驟二排序：排除只標短期者，依影響程度排序
export function ranked(st) {
  const eligible = st.s2.items.filter((i) => i.timing.length && !(i.timing.length === 1 && i.timing[0] === 'short'));
  return [...eligible].sort((a, b) => (Number(b.impact) || 0) - (Number(a.impact) || 0));
}

export function check(st) {
  const r = { s0: { missing: [], warn: [] }, s1: { missing: [], warn: [] }, s2: { missing: [], warn: [] }, s3: { missing: [], warn: [] }, s4: { missing: [], warn: [] }, s5: { missing: [], warn: [] } };
  const m = st.meta;
  if (!filled(m.company)) r.s0.missing.push('公司名稱');
  if (!filled(m.period)) r.s0.missing.push('報導期間');
  if (!filled(m.mode)) r.s0.missing.push('首次或續年');
  if (!filled(m.departments)) r.s0.missing.push('參與部門');

  // 步驟一
  if (!st.s1.segments.length) r.s1.missing.push('至少一個價值鏈環節');
  st.s1.segments.forEach((s, i) => {
    const n = `第 ${i + 1} 列`;
    if (!filled(s.name)) r.s1.missing.push(`${n} 環節名稱`);
    if (!filled(s.locations)) r.s1.missing.push(`${s.name || n} 主要據點`);
    if (!filled(s.share)) r.s1.missing.push(`${s.name || n} 營收或成本占比`);
    if (!filled(s.resources)) r.s1.missing.push(`${s.name || n} 關鍵資源`);
    if (s.resources.includes('其他') && !filled(s.resourcesOther)) r.s1.missing.push(`${s.name || n} 其他關鍵資源說明`);
    if (!filled(s.dept)) r.s1.missing.push(`${s.name || n} 負責部門`);
  });
  if (!filled(st.s1.scope)) r.s1.missing.push('分析營運範圍');
  const depts = new Set(st.s1.segments.map((s) => s.dept.trim()).filter(Boolean));
  if (depts.size === 1 && st.s1.segments.length > 1) r.s1.warn.push('所有環節都由同一個部門負責。報告提醒：由單一部門完成價值鏈地圖，容易只剩廠區與排放源，看不到營收端的風險。請確認財務、業務、採購是否參與。');

  // 步驟二
  if (!filled(st.s2.threshold)) r.s2.missing.push('影響程度評分門檻');
  for (const k of ['short', 'mid', 'long']) {
    const h = st.s2.horizons[k];
    const lbl = { short: '短期', mid: '中期', long: '長期' }[k];
    if (!filled(h.years)) r.s2.missing.push(`${lbl}定義（年數）`);
    if (!filled(h.link)) r.s2.missing.push(`${lbl}連結的規劃期間`);
    if (h.link === '其他' && !filled(h.linkOther)) r.s2.missing.push(`${lbl}規劃期間說明`);
  }
  if (!st.s2.items.length) r.s2.missing.push('至少一項風險或機會');
  st.s2.items.forEach((it, i) => {
    const n = it.name || `第 ${i + 1} 項`;
    if (!filled(it.name)) r.s2.missing.push(`第 ${i + 1} 項名稱`);
    if (!filled(it.type)) r.s2.missing.push(`${n} 類型`);
    if (!filled(it.segId) || !st.s1.segments.find((s) => s.id === it.segId)) r.s2.missing.push(`${n} 落點環節（必須能在價值鏈地圖找到位置）`);
    if (!filled(it.impact)) r.s2.missing.push(`${n} 影響程度`);
    if (!filled(it.timing)) r.s2.missing.push(`${n} 發生時點`);
    if (!filled(it.basis)) r.s2.missing.push(`${n} 判斷依據`);
  });
  const sel = selectedRisks(st);
  if (st.s2.items.length && sel.length === 0) r.s2.missing.push('勾選要進入步驟三的項目');
  if (sel.length && (sel.length < 3 || sel.length > 5)) r.s2.warn.push(`目前勾選 ${sel.length} 項。報告建議挑出三到五項作為情境分析的核心；若有理由不在此範圍，請在判斷依據中說明。`);
  if (sel.some((i) => i.timing.length === 1 && i.timing[0] === 'short')) r.s2.warn.push('有勾選項目只標示短期。不同情境在短期內差異很小，短期風險較適合交給既有的預算與風險管理處理。');
  const hasPhysical = st.s2.items.some((i) => ['acute', 'chronic'].includes(i.type));
  if (st.s2.items.length >= 3 && !hasPhysical) r.s2.warn.push('清單中沒有任何實體風險。請確認是否遺漏淹水、高溫、缺水等立即性或長期性實體風險。');

  // 步驟三
  if (!st.s3.vars.length) r.s3.missing.push('至少一個驅動變數');
  st.s3.vars.forEach((v, i) => {
    const n = v.name || `第 ${i + 1} 個變數`;
    if (!filled(v.name)) r.s3.missing.push(`第 ${i + 1} 個變數名稱`);
    if (!filled(v.riskIds)) r.s3.missing.push(`${n} 來源風險`);
    if (!filled(v.cat)) r.s3.missing.push(`${n} 假設類別`);
    if (!filled(v.impact)) r.s3.missing.push(`${n} 影響程度`);
    if (!filled(v.uncert)) r.s3.missing.push(`${n} 不確定程度`);
    if (v.override && v.override !== systemTriage(v) && !filled(v.overrideReason)) r.s3.missing.push(`${n} 覆寫分流的理由`);
  });
  const kv = keyVars(st);
  if (st.s3.vars.length && (kv.length < 1 || kv.length > 5)) r.s3.warn.push(`目前有 ${kv.length} 個關鍵不確定性。報告建議三到五個：太少，情境之間拉不開差異；太多，情境數量難以管理。`);
  for (const c of ASSUMPTION_CATS) {
    const has = st.s3.vars.some((v) => v.cat === c.v);
    const na = st.s3.na[c.v];
    if (st.s3.vars.length && !has && !na?.checked) r.s3.warn.push(`${c.label}還沒有任何驅動變數。這一類還沒想過，或已考量但不適用？若不適用請勾選並填理由。`);
    if (na?.checked && !filled(na.reason)) r.s3.missing.push(`${c.label}不適用的理由`);
  }
  sel.forEach((it) => { if (!st.s3.vars.some((v) => v.riskIds.includes(it.id))) r.s3.warn.push(`步驟二勾選的「${it.name}」還沒有拆出任何驅動變數。`); });

  // 步驟四
  const sc = st.s4.scen;
  if (!sc.length) r.s4.missing.push('至少選擇一個情境');
  sc.forEach((s, i) => {
    const n = scenName(s) || `第 ${i + 1} 個情境`;
    if (!filled(s.libId)) r.s4.missing.push(`第 ${i + 1} 個情境名稱`);
    if (s.libId === 'custom' && !filled(s.customName)) r.s4.missing.push(`第 ${i + 1} 個自訂情境名稱`);
    if (s.libId === 'custom' && !filled(s.customSource)) r.s4.missing.push(`${n} 來源`);
    if (!filled(s.use)) r.s4.missing.push(`${n} 用途`);
    if (s.use && s.use !== 'both' && !filled(s.pairId)) r.s4.missing.push(`${n} 配對情境`);
    if (!filled(s.reason)) r.s4.missing.push(`${n} 選擇理由`);
    if (!filled(s.varIds)) r.s4.missing.push(`${n} 對應的關鍵不確定性（情境不能與步驟三脫鉤）`);
    s.varIds.forEach((vid) => { const v = st.s3.vars.find((x) => x.id === vid); if (v && !filled(s.values[vid])) r.s4.missing.push(`${n}：「${v.name}」在此情境的方向或數值`); });
    if (!filled(s.narrative)) r.s4.missing.push(`${n} 情境敘事`);
    if (!filled(s.horizon)) r.s4.missing.push(`${n} 時間範圍`);
  });
  if (sc.length) {
    const libs = sc.map(libOf).filter(Boolean);
    const trans = sc.filter((s) => s.use === 'transition' || s.use === 'both');
    const phys = sc.filter((s) => s.use === 'physical' || s.use === 'both');
    if (!trans.length || !phys.length) r.s4.warn.push('最低組合是一個轉型風險劇烈的情境加上一個實體風險嚴峻的情境（第 22 段(b)(i)(2)(3)）。目前缺少' + (!trans.length ? '轉型' : '實體') + '風險用途的情境。');
    const ngfs = libs.filter((l) => l.source === 'NGFS 第五版');
    if (ngfs.length === libs.length && libs.length && libs.every((l) => l.family === '有序轉型')) r.s4.warn.push('所選情境都屬有序轉型（1.5°C 至 2°C 世界）。只測試這類情境，淹水、高溫、缺水等實體風險會被系統性低估。');
    const fams = new Set(ngfs.map((l) => l.family));
    if (ngfs.length >= 2 && fams.size === 1) r.s4.warn.push('所選 NGFS 情境都屬同一類別，情境之間的差異可能太小。');
    const seen = new Set();
    sc.forEach((s) => {
      if (!s.pairId) return;
      const p = sc.find((x) => x.id === s.pairId);
      if (!p) return;
      const k = [s.id, p.id].sort().join('|');
      if (seen.has(k)) return;
      seen.add(k);
      const a = WARMING_BAND[s.libId], b = WARMING_BAND[p.libId];
      if (a && b && a !== b && !filled(s.pairReason) && !filled(p.pairReason)) r.s4.missing.push(`「${scenName(s)}」與「${scenName(p)}」描述的升溫水準不同，請在其中一個情境填寫配對理由（例如刻意作為壓力測試），草稿會寫入 22(b)(i)(5)`);
    });
    const commonIds = commonVars(st).map((v) => v.id);
    sc.forEach((s) => { if (s.varIds.some((id) => commonIds.includes(id))) r.s4.warn.push(`「${scenName(s)}」用了步驟三分流為共同假設的變數來拉開差異。確定的趨勢不宜當成情境差異。`); });
    kv.forEach((v) => { if (!sc.some((s) => s.varIds.includes(v.id))) r.s4.warn.push(`關鍵不確定性「${v.name}」沒有被任何情境使用。`); });
  }

  // 步驟五
  const s5 = st.s5;
  if (!filled(s5.finance)) r.s5.missing.push('財務資源');
  if (!filled(s5.assets)) r.s5.missing.push('資產彈性');
  if (!filled(s5.invest)) r.s5.missing.push('調適與減緩投資');
  if (!s5.noRegret.some(filled)) r.s5.missing.push('至少一項無悔行動');
  s5.cond.forEach((c, i) => { if (filled(c.action) && (!filled(c.varId) || !filled(c.threshold))) r.s5.missing.push(`條件行動第 ${i + 1} 項的觸發變數與門檻`); });
  if (!filled(s5.conclusion)) r.s5.missing.push('韌性結論');
  if (filled(s5.conclusion) && sc.length && !sc.some((s) => s5.conclusion.includes(scenName(s)))) r.s5.warn.push('韌性結論沒有提到任何一個所選情境。第 22 段(a)要的是推論過程：在哪個情境下、靠哪些財務資源或資產彈性撐住。');
  const cells = Object.values(s5.matrix || {}).flatMap((byVar) => Object.values(byVar).flatMap((bySeg) => Object.values(bySeg)));
  if (!cells.some((c) => c.dir)) r.s5.missing.push('衝擊矩陣（至少判斷一格）');
  if (!filled(s5.unquantReason)) r.s5.missing.push('未量化原因（衝擊矩陣以高中低標示時，依第 19 段說明原因）');
  return r;
}

export const isComplete = (r, step) => r[step].missing.length === 0;
export { RISK_TYPES };
