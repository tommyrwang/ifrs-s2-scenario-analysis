import * as C from './content.js';
import { load, save } from './store.js';
import { check, triage, systemTriage, ranked, keyVars, commonVars, selectedRisks, scenName, libOf } from './rules.js';
import { METHODS, compute } from './carbon.js';
import { buildDraft } from './draft.js';
import { exportDraftDocx, exportEvidenceDocx } from './export.js';

const KEY = 'project';
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HZ = { short: '短期', mid: '中期', long: '長期' };

function blank() {
  return {
    version: 1,
    meta: { company: '', period: '', mode: '', analysisYear: '', departments: '', preparer: '' },
    s1: { segments: C.DEFAULT_SEGMENTS.map((n) => ({ id: uid(), name: n, locations: '', share: '', resources: [], resourcesOther: '', dept: '', note: '' })), scope: '' },
    s2: { threshold: '', horizons: { short: { years: '', link: '', linkOther: '' }, mid: { years: '', link: '', linkOther: '' }, long: { years: '', link: '', linkOther: '' } }, items: [] },
    s3: { vars: [], na: {} },
    s4: { scen: [], carbon: { emission: '', emissionYear: '', path: 'flat', pct: '', customEmission: {}, leakage: '', period: '', plan: '無', planFuture: '', planReason: '', fx: '', fxDate: '', infl: '', inflSource: '', profit: '', years: [], ngfsVersion: '', ngfsDate: '', prices: {}, model: '', region: '', m2base: '', m2baseReason: '', m3: {}, m3source: '', chosen: '', chosenReason: '' } },
    s5: { matrix: {}, finance: '', assets: '', invest: '', noRegret: [''], cond: [], conclusion: '', unquantReason: '' },
    log: [],
  };
}

let st = blank();
let page = 's0';
let saveTimer = null;

const PAGES = [
  { id: 's0', label: '開始' },
  ...C.STEPS.map((s) => ({ id: s.id, label: `步驟${s.no}` , sub: s.title })),
  { id: 'out', label: '產出' },
];

function get(path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), st); }
function set(path, val) {
  const ks = path.split('.');
  let o = st;
  for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; }
  o[ks.at(-1)] = val;
}
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => { await save(KEY, st); flash('已儲存於本機瀏覽器'); }, 400);
}
function flash(msg) { const el = document.getElementById('savestate'); if (el) { el.textContent = msg; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 1200); } }
function logEvent(step, rule, action) { st.log.push({ time: new Date().toISOString(), step, rule, action }); }

// ── 共用元件 ──
const inp = (path, ph = '', type = 'text') => `<input type="${type}" data-path="${path}" value="${esc(get(path))}" placeholder="${esc(ph)}">`;
const area = (path, ph = '', rows = 3) => `<textarea data-path="${path}" rows="${rows}" placeholder="${esc(ph)}">${esc(get(path))}</textarea>`;
const sel = (path, opts, ph = '請選擇') => `<select data-path="${path}"><option value="">${ph}</option>${opts.map((o) => { const v = typeof o === 'object' ? o.v : o; const l = typeof o === 'object' ? o.label : o; return `<option value="${esc(v)}" ${String(get(path)) === String(v) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
const multi = (path, opts) => `<div class="chips">${opts.map((o) => { const v = typeof o === 'object' ? o.v : o; const l = typeof o === 'object' ? o.label : o; return `<label class="chip"><input type="checkbox" data-multi="${path}" value="${esc(v)}" ${(get(path) || []).includes(v) ? 'checked' : ''}><span>${esc(l)}</span></label>`; }).join('')}</div>`;
const field = (label, html, req = true, hint = '') => `<label class="field"><span class="lbl">${esc(label)}${req ? '<em>必</em>' : ''}</span>${html}${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</label>`;

function clausesBox(keys) {
  return `<details class="clauses"><summary>條文輔助說明（${keys.length} 段）</summary>
    <p class="disclaimer">${esc(C.CLAUSE_DISCLAIMER)}</p>
    ${keys.map((k) => `<div class="clause"><b>條文要旨｜${esc(C.CLAUSE_LABELS[k])}</b><p>${esc(C.CLAUSES[k])}</p></div>`).join('')}
    <p class="links">${C.OFFICIAL_LINKS.map((l) => `<a href="${l.url}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join('　')}</p>
  </details>`;
}

function stepHead(s) {
  return `<header class="stephead"><div class="kicker">步驟${s.no}</div><h1>${esc(s.title)}</h1>
    <p class="question"><b>要回答的問題：</b>${esc(s.question)}</p>
    <details class="guide" open><summary>為什麼、怎麼做</summary><p>${esc(s.why)}</p><p><b>怎麼做：</b>${esc(s.how)}</p><p class="pit"><b>常見誤區：</b>${esc(s.pitfall)}</p></details>
    ${clausesBox(s.clauses)}</header>`;
}

// ── 起始頁 ──
function renderS0() {
  return `<header class="stephead"><div class="kicker">IFRS S2 氣候情境分析引導工具</div><h1>先看懂自己，再選情境</h1>
    <p class="lead">這個工具帶首次依 IFRS S2 編製的企業，依序走完情境分析五個步驟，最後產出第 22 段逐款揭露草稿與佐證底稿。工具只負責引導、檢核與留下紀錄；凡是需要企業判斷的選擇，工具只列出選項、取捨與提醒，不替你決定。</p>
    <div class="notice"><b>資料只存在你的瀏覽器。</b>你填寫的內容存於本機瀏覽器（IndexedDB），不會上傳任何伺服器。換電腦或清除瀏覽器資料前，請先到「產出」頁匯出 JSON 備份檔。</div>
    ${clausesBox(['B1-B2', 'B17', 'BC65', 'B18'])}
  </header>
  <section class="card"><h2>基本設定</h2><div class="grid2">
    ${field('公司名稱', inp('meta.company'))}
    ${field('報導期間', inp('meta.period', '例如：2026 年度（2026/1/1 至 2026/12/31）'))}
    ${field('首次或續年', sel('meta.mode', ['首次', '續年']), true, '續年可沿用上年度步驟一至四，只重做步驟五（B18）')}
    ${st.meta.mode === '續年' ? field('情境分析執行年度', inp('meta.analysisYear', '例如：2026 年度'), true, '依 B18，情境分析可配合策略規劃週期更新，韌性評估每年都要做') : ''}
    ${field('參與部門', inp('meta.departments', '例如：財務、業務、採購、廠務、永續'), true, '報告提醒：由單一部門完成，價值鏈地圖與衝擊評估都會失真')}
    ${field('填寫人', inp('meta.preparer'), false)}
  </div></section>
  <section class="card"><h2>載入既有資料</h2><p>如有先前匯出的 JSON 備份檔，可在此匯入；匯入會覆蓋目前瀏覽器中的內容。</p>
    <input type="file" accept="application/json" id="importfile"> <button data-action="reset" class="ghost">清空重來</button></section>`;
}

// ── 步驟一 ──
function renderS1() {
  const s = C.STEPS[0];
  const rows = st.s1.segments.map((g, i) => `<tr>
    <td>${inp(`s1.segments.${i}.name`)}</td>
    <td>${area(`s1.segments.${i}.locations`, '縣市或國家層級即可', 2)}</td>
    <td>${sel(`s1.segments.${i}.share`, C.SHARES)}</td>
    <td>${multi(`s1.segments.${i}.resources`, C.RESOURCES)}${g.resources.includes('其他') ? inp(`s1.segments.${i}.resourcesOther`, '說明其他關鍵資源') : ''}</td>
    <td>${inp(`s1.segments.${i}.dept`)}</td>
    <td>${area(`s1.segments.${i}.note`, '', 2)}</td>
    <td><button class="x" data-action="del" data-list="s1.segments" data-i="${i}" title="刪除">×</button></td></tr>`).join('');
  return `${stepHead(s)}
  <section class="card"><h2>價值鏈地圖</h2>
    <div class="tablewrap"><table class="ws"><thead><tr><th>環節名稱<em>必</em></th><th>主要據點<em>必</em></th><th>營收或成本占比<em>必</em></th><th>關鍵資源<em>必</em></th><th>負責部門<em>必</em></th><th>備註</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <button data-action="add-seg">＋ 新增環節</button></section>
  <section class="card"><h2>分析營運範圍</h2>${field('分析營運範圍', area('s1.scope', '說明本次情境分析涵蓋哪些營運部門、廠區、子公司與價值鏈段落，以及排除者與理由'), true, '對應第 22 段(b)(i)(7)')}</section>`;
}

// ── 步驟二 ──
function renderS2() {
  const s = C.STEPS[1];
  const segOpts = st.s1.segments.map((g) => ({ v: g.id, label: g.name || '（未命名）' }));
  const hz = ['short', 'mid', 'long'].map((k) => `<div class="hz"><b>${HZ[k]}</b>${field('年數', inp(`s2.horizons.${k}.years`, '例如：1 年以內'))}${field('連結的規劃期間', sel(`s2.horizons.${k}.link`, C.PLAN_LINKS))}${st.s2.horizons[k].link === '其他' ? field('說明', inp(`s2.horizons.${k}.linkOther`)) : ''}</div>`).join('');
  const rows = st.s2.items.map((it, i) => `<tr>
    <td>${inp(`s2.items.${i}.name`)}</td>
    <td>${sel(`s2.items.${i}.type`, C.RISK_TYPES)}</td>
    <td>${sel(`s2.items.${i}.segId`, segOpts)}</td>
    <td>${sel(`s2.items.${i}.impact`, ['1', '2', '3', '4', '5'])}</td>
    <td>${multi(`s2.items.${i}.timing`, [{ v: 'short', label: '短' }, { v: 'mid', label: '中' }, { v: 'long', label: '長' }])}</td>
    <td>${area(`s2.items.${i}.basis`, '', 2)}</td>
    <td class="c">${it.round === 2 ? '第二輪' : '第一輪'}</td>
    <td><button class="x" data-action="del" data-list="s2.items" data-i="${i}">×</button></td></tr>`).join('');
  const rk = ranked(st);
  const excluded = st.s2.items.filter((i) => i.timing.length === 1 && i.timing[0] === 'short');
  const rankRows = rk.map((it, n) => `<tr><td class="c">${n + 1}</td><td>${esc(it.name)}</td><td>${esc(C.RISK_TYPES.find((t) => t.v === it.type)?.label || '')}</td><td class="c">${esc(it.impact)}</td><td>${it.timing.map((t) => HZ[t]).join('、')}</td><td class="c"><input type="checkbox" data-select="${it.id}" ${it.selected ? 'checked' : ''}></td></tr>`).join('');
  const round2 = st.s4.scen.length ? `<div class="notice">你已完成情境選擇。請回頭檢查：是否有只在特定情境下才浮現、第一輪沒有想到的風險（例如只有在失序轉型情境下才浮現的融資成本上升）？如有，以「第二輪」新增，對應第 25 段(a)(ii)。<button data-action="add-item2">＋ 新增第二輪項目</button></div>` : '';
  return `${stepHead(s)}
  <section class="card"><h2>短中長期定義</h2><p class="hint">應連結企業既有的規劃期間，不宜直接套用 2030、2040、2050 這組國際常見年份（第 10 段(d)）。</p><div class="grid3">${hz}</div></section>
  <section class="card"><h2>影響程度評分門檻</h2>${field('門檻說明', area('s2.threshold', '例如：5 分＝占營業利益 10% 以上；4 分＝5% 至 10%……'), true, '門檻由企業自訂，常見做法是以占營業利益或營收的百分比分級')}</section>
  <section class="card"><h2>風險與機會清單</h2>
    <div class="tablewrap"><table class="ws"><thead><tr><th>項目名稱<em>必</em></th><th>類型<em>必</em></th><th>落點環節<em>必</em></th><th>影響程度 1–5<em>必</em></th><th>發生時點<em>必</em></th><th>判斷依據<em>必</em></th><th>輪次</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <button data-action="add-item">＋ 新增項目</button>${round2}</section>
  <section class="card"><h2>排序與挑選</h2><p class="hint">已排除只標示短期的項目，其餘依影響程度排序。系統只排序，不預先勾選；請自行勾選三到五項進入步驟三。被排除的短期項目仍保留在第 10 段的風險清單中。</p>
    <div class="tablewrap"><table class="ws"><thead><tr><th>#</th><th>項目</th><th>類型</th><th>影響</th><th>時點</th><th>進入步驟三</th></tr></thead><tbody>${rankRows || '<tr><td colspan="6" class="empty">尚無可排序項目</td></tr>'}</tbody></table></div>
    ${excluded.length ? `<p class="hint">只標示短期而未列入排序：${excluded.map((i) => esc(i.name || '未命名')).join('、')}</p>` : ''}</section>`;
}

// ── 步驟三 ──
function renderS3() {
  const s = C.STEPS[2];
  const riskOpts = selectedRisks(st).map((r) => ({ v: r.id, label: r.name || '（未命名）' }));
  const rows = st.s3.vars.map((v, i) => {
    const sys = systemTriage(v);
    return `<tr>
    <td>${inp(`s3.vars.${i}.name`)}</td>
    <td>${riskOpts.length ? multi(`s3.vars.${i}.riskIds`, riskOpts) : '<span class="hint">請先在步驟二勾選項目</span>'}</td>
    <td>${sel(`s3.vars.${i}.cat`, C.ASSUMPTION_CATS.map((c) => ({ v: c.v, label: c.label })))}</td>
    <td>${sel(`s3.vars.${i}.impact`, ['高', '低'])}</td>
    <td>${sel(`s3.vars.${i}.uncert`, ['高', '低'])}</td>
    <td><div class="triage">系統建議：<b>${sys || '—'}</b></div>${sel(`s3.vars.${i}.override`, ['共同假設', '關鍵不確定性', '不納入'], '採用系統建議')}${v.override && v.override !== sys ? area(`s3.vars.${i}.overrideReason`, '覆寫理由（必填）', 2) : ''}</td>
    <td>${area(`s3.vars.${i}.indicator`, C.ASSUMPTION_CATS.find((c) => c.v === v.cat)?.sources || '', 2)}</td>
    <td><button class="x" data-action="del" data-list="s3.vars" data-i="${i}">×</button></td></tr>`;
  }).join('');
  const cats = C.ASSUMPTION_CATS.map((c) => {
    const has = st.s3.vars.some((v) => v.cat === c.v);
    const na = st.s3.na[c.v] || {};
    return `<tr><td>${esc(c.label)}</td><td>${esc(c.drivers)}</td><td>${esc(c.sources)}</td><td class="c">${has ? '已有變數' : `<label><input type="checkbox" data-path-bool="s3.na.${c.v}.checked" ${na.checked ? 'checked' : ''}> 已考量，不適用</label>${na.checked ? area(`s3.na.${c.v}.reason`, '理由（必填）', 2) : ''}`}</td></tr>`;
  }).join('');
  return `${stepHead(s)}
  <section class="card"><h2>五類假設檢核表</h2><p class="hint">取自報告表二。常見驅動變數與資料來源僅作提示。</p>
    <div class="tablewrap"><table class="ws"><thead><tr><th>假設類別</th><th>常見驅動變數</th><th>台灣可觀察指標與資料來源</th><th>狀態</th></tr></thead><tbody>${cats}</tbody></table></div></section>
  <section class="card"><h2>驅動變數與分流</h2>
    <table class="mini"><tr><th>影響程度</th><th>不確定程度</th><th>系統建議</th></tr><tr><td>高</td><td>低</td><td>共同假設：放進所有情境</td></tr><tr><td>高</td><td>高</td><td>關鍵不確定性：情境要拉開的變數</td></tr><tr><td>低</td><td>高或低</td><td>不納入：保留紀錄</td></tr></table>
    <div class="tablewrap"><table class="ws"><thead><tr><th>驅動變數<em>必</em></th><th>來源風險<em>必</em></th><th>假設類別<em>必</em></th><th>影響<em>必</em></th><th>不確定<em>必</em></th><th>分流結果</th><th>可觀察指標與資料來源</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <button data-action="add-var">＋ 新增驅動變數</button></section>`;
}

// ── 步驟四 ──
function renderS4() {
  const s = C.STEPS[3];
  const kv = keyVars(st);
  const lib = C.SCENARIOS.map((x) => ({ v: x.id, label: `${x.source}｜${x.name}` }));
  const cards = st.s4.scen.map((sc, i) => {
    const L = libOf(sc);
    const others = st.s4.scen.filter((o) => o.id !== sc.id).map((o) => ({ v: o.id, label: scenName(o) }));
    const vals = sc.varIds.map((vid) => { const v = st.s3.vars.find((x) => x.id === vid); return v ? field(`「${v.name}」在此情境的方向或數值`, inp(`s4.scen.${i}.values.${vid}`)) : ''; }).join('');
    return `<div class="scen"><div class="scenhead"><b>情境 ${i + 1}</b><button class="x" data-action="del" data-list="s4.scen" data-i="${i}">×</button></div>
      <div class="grid2">${field('情境', sel(`s4.scen.${i}.libId`, lib))}
      ${sc.libId === 'custom' ? field('自訂情境名稱', inp(`s4.scen.${i}.customName`)) + field('來源', inp(`s4.scen.${i}.customSource`)) : ''}
      ${field('用途', sel(`s4.scen.${i}.use`, [{ v: 'transition', label: '轉型風險' }, { v: 'physical', label: '實體風險' }, { v: 'both', label: '兩者' }]))}
      ${sc.use && sc.use !== 'both' ? field('配對情境', others.length ? sel(`s4.scen.${i}.pairId`, others) : '<span class="hint">請先新增另一個情境</span>', true, '轉型與實體配對') : ''}
      ${field('時間範圍', multi(`s4.scen.${i}.horizon`, [{ v: 'short', label: '短期' }, { v: 'mid', label: '中期' }, { v: 'long', label: '長期' }]))}</div>
      ${L && L.id !== 'custom' ? `<p class="libnote"><b>${esc(L.family)}</b>${L.warming ? `｜${esc(L.warming)}` : ''}${L.note ? `｜${esc(L.note)}` : ''}</p>` : ''}
      ${sc.pairId ? field('配對理由', area(`s4.scen.${i}.pairReason`, '若配對情境的升溫水準不同（例如刻意以 SSP5-8.5 作壓力測試），請說明', 2), false) : ''}
      ${field('選擇理由', area(`s4.scen.${i}.reason`, '為什麼這個情境與評估本公司的氣候韌性相關'))}
      ${field('對應的關鍵不確定性', kv.length ? multi(`s4.scen.${i}.varIds`, kv.map((v) => ({ v: v.id, label: v.name }))) : '<span class="hint">步驟三尚無分流為關鍵不確定性的變數</span>')}
      ${vals}
      ${field('情境敘事', area(`s4.scen.${i}.narrative`, '描述這個世界的政策、市場、技術與氣候樣貌，對台灣的意涵，以及各關鍵不確定性在此情境下的數值或方向（建議 300 至 600 字）', 8))}</div>`;
  }).join('');
  const libTable = C.SCENARIOS.filter((x) => x.source === 'NGFS 第五版').map((x) => `<tr><td>${esc(x.family)}</td><td>${esc(x.name)}</td><td>${esc([x.note, x.warming].filter(Boolean).join('；'))}</td></tr>`).join('');
  return `${stepHead(s)}
  <section class="card"><h2>情境參數庫：NGFS 第五版長期情境</h2><div class="tablewrap"><table class="ws"><thead><tr><th>類別</th><th>情境</th><th>設定要點</th></tr></thead><tbody>${libTable}</tbody></table></div>
  <p class="hint">資料來源：NGFS (2024, 2025a, 2025b)。NGFS 說明第五版實體風險損失估計所依據之 Kotz 等人（2024）論文已撤回，受影響者包括 REMIND-MAgPIE「Integrated Physical Damages」情境、部分 NiGEM 實體與綜合產出及「Kotz-Wenz」GDP 變數；其他變數不受影響。</p></section>
  <section class="card"><h2>所選情境</h2>${cards || '<p class="empty">尚未新增情境</p>'}<button data-action="add-scen">＋ 新增情境</button></section>
  ${renderCarbon()}`;
}

function renderCarbon() {
  const c = st.s4.carbon;
  const scens = st.s4.scen.filter((s) => libOf(s)?.ngfsKey);
  const years = (c.years || []).map(Number).sort();
  let table = '';
  if (scens.length && years.length) {
    const head = `<tr><th>情境</th><th>方法</th>${years.map((y) => `<th>${y}</th>`).join('')}</tr>`;
    const body = scens.map((s) => {
      const key = libOf(s).ngfsKey;
      return METHODS.map((m, mi) => {
        const cells = years.map((y) => {
          const r = compute(c, key, m.v, y);
          if (r.rate === null) return `<td class="na" title="${esc(r.note)}">${esc(r.note)}</td>`;
          const pct = r.fee !== null && Number(c.profit) ? `<br><span class="hint">占營業利益 ${(r.fee / Number(c.profit) * 100).toFixed(1)}%</span>` : '';
          return `<td>費率 ${Math.round(r.rate).toLocaleString()} 元${r.fee !== null ? `<br><b>碳費 ${Math.round(r.fee).toLocaleString()} 元</b>` : ''}${pct}${r.note ? `<br><span class="warn">${esc(r.note)}</span>` : ''}</td>`;
        }).join('');
        return `<tr>${mi === 0 ? `<td rowspan="3">${esc(scenName(s))}</td>` : ''}<td>${esc(m.label.replace(/：.*/, ''))}</td>${cells}</tr>`;
      }).join('');
    }).join('');
    table = `<div class="tablewrap"><table class="ws calc">${head}${body}</table></div>`;
  }
  const m3inputs = scens.length && years.length ? scens.map((s) => { const key = libOf(s).ngfsKey; return `<div class="m3row"><b>${esc(scenName(s))}</b>${years.map((y) => field(`${y} 年費率（元／公噸）`, inp(`s4.carbon.m3.${key}.${y}`, '', 'number'), false)).join('')}</div>`; }).join('') : '';
  const pyears = [...new Set([...(c.m2base ? [Number(c.m2base)] : []), ...years])].sort();
  const priceGrid = scens.length && pyears.length ? `<div class="tablewrap"><table class="ws"><tr><th>情境</th>${pyears.map((y) => `<th>${y} 年<br><span class="hint">US$2010/t CO2</span></th>`).join('')}</tr>${scens.map((s) => { const key = libOf(s).ngfsKey; return `<tr><td>${esc(scenName(s))}</td>${pyears.map((y) => `<td>${inp(`s4.carbon.prices.${key}.${y}`, '', 'number')}</td>`).join('')}</tr>`; }).join('')}</table></div>` : '<p class="empty">請先在上方選擇 NGFS 情境，並勾選試算年份（使用方法二時也請先選基準年）。</p>';
  const ngfsGuide = `<div class="unitwarn"><b>單位提醒：</b>NGFS 碳價單位為 <b>2010 年美元／公噸 CO2</b>（US$2010/t CO2），不是當年美元，也不是新臺幣。請照原值填入，不要自行換算；方法一會再用下方的換算係數與匯率轉成新臺幣。</div>
    <ol class="steps">
      <li>開啟 <a href="https://data.ene.iiasa.ac.at/ngfs/" target="_blank" rel="noopener">NGFS Scenario Explorer</a>（IIASA 維護，目前為第五版 Phase V），點登入框下方的「Guest login」以訪客身分進入，不需註冊。</li>
      <li>在工作區清單中開啟公開工作區「2.a GCAM 6.0 NGFS: Energy system and policy」，第一個面板就是「Carbon Price」。其他模型請找同系列工作區，例如「2.b MESSAGEix-GLOBIOM 2.0-M-R12」。</li>
      <li>點面板工具列的「Show as table」切成表格，可看到 Model、Scenario、Region、Variable（<code>Price|Carbon</code>）、Unit 與各年數值。</li>
      <li>面板預設區域為 World。要改區域，點面板右側的篩選按鈕，在「Regions」分頁選擇後套用。</li>
      <li>把數值填入下表，並記下版本、模型、區域與查詢日期；需要原始檔作為底稿佐證時，可從網站上方的「Downloads」或面板的下載功能保存。</li>
    </ol>
    <p class="hint">同一情境由不同模型產出的碳價可能相差數倍，請自行決定採用哪個模型與區域，並在佐證底稿說明理由。官方說明見 <a href="https://www.ngfs.net/ngfs-scenarios-portal/data-resources/" target="_blank" rel="noopener">NGFS Scenarios Portal：Explore the data</a>。</p>`;
  return `<section class="card"><h2>碳費半量化計算</h2>
    <p>對所選的 NGFS 情境，用三種轉譯方法各算一次未來碳費並排呈現。三種方式算出的結果可能相差數倍，足以改變韌性結論；轉譯方式本身屬於第 22 段(b)(ii)(1)要求揭露的政策假設。</p>
    <details class="clauses"><summary>《碳費收費辦法》相關條文</summary>${C.CARBON_FEE.articles.map((a) => `<div class="clause"><b>${esc(a.no)}</b><p>${esc(a.text)}</p>${a.note ? `<p class="hint">${esc(a.note)}</p>` : ''}</div>`).join('')}<p class="hint">${esc(C.CARBON_FEE.ratesSource)}。${esc(C.CARBON_FEE.amendmentNote)}資料整理日期 ${C.CARBON_FEE.asOf}。</p><p class="links"><a href="${C.CARBON_FEE.lawUrl}" target="_blank" rel="noopener">全國法規資料庫：碳費收費辦法</a></p></details>
    <table class="mini">${METHODS.map((m) => `<tr><td><b>${esc(m.label)}</b></td><td>${esc(m.formula)}</td><td>${esc(m.limit)}</td></tr>`).join('')}</table>
    <h3>排放與收費條件</h3><div class="grid3">
      ${field('基準排放量（公噸 CO2e）', inp('s4.carbon.emission', '收費對象工廠之直接排放加用電間接排放', 'number'))}
      ${field('基準排放量年度', inp('s4.carbon.emissionYear', '例如 2025', 'number'))}
      ${field('排放量路徑', sel('s4.carbon.path', [{ v: 'flat', label: '持平' }, { v: 'pct', label: '每年減少 X%' }, { v: 'custom', label: '自訂各年數值' }]))}
      ${c.path === 'pct' ? field('每年減少（%）', inp('s4.carbon.pct', '', 'number')) : ''}
      ${field('是否屬高碳洩漏風險事業', sel('s4.carbon.leakage', ['是', '否']), true, '決定 K 值（2.5 萬公噸或零）')}
      ${field('自主減量計畫', sel('s4.carbon.plan', [{ v: '無', label: '無' }, { v: 'A', label: '優惠費率 A（50 元）' }, { v: 'B', label: '優惠費率 B（100 元）' }]))}
      ${c.leakage === '是' && c.plan !== '無' ? field('排放量調整係數適用期別', sel('s4.carbon.period', [{ v: '1', label: '第一期 0.2' }, { v: '2', label: '第二期 0.4' }, { v: '3', label: '第三期 0.6' }]), true, '套用於所有試算年份，屬使用者假設') : ''}
      ${c.plan !== '無' ? field('未來年度是否維持優惠比例', sel('s4.carbon.planFuture', [{ v: 'keep', label: '假設維持（情境費率 × 優惠費率 ÷ 300）' }, { v: 'general', label: '改按一般費率計算' }])) + field('理由', area('s4.carbon.planReason', '是否持續符合優惠條件屬使用者假設', 2)) : ''}
      ${field('營業利益（新臺幣，選填）', inp('s4.carbon.profit', '', 'number'), false, '用於顯示碳費占營業利益比例')}
    </div>
    ${c.path === 'custom' && years.length ? `<div class="grid3">${years.map((y) => field(`${y} 年排放量`, inp(`s4.carbon.customEmission.${y}`, '', 'number'))).join('')}</div>` : ''}
    <h3>情境碳價與換算</h3><div class="grid3">
      ${field('試算年份', multi('s4.carbon.years', ['2030', '2035', '2040', '2050']))}
      ${field('方法二基準年', sel('s4.carbon.m2base', [{ v: '2025', label: '2025 年（貼近現況；低碳價情境倍數易失真）' }, { v: '2030', label: '2030 年（倍數較穩；等於假設費率至 2030 年維持 300 元）' }]), true, '由你判斷，不預選')}
      ${c.m2base ? field('基準年選擇理由', area('s4.carbon.m2baseReason', '', 2)) : ''}
      ${field('2010 年美元換算當期係數（方法一）', inp('s4.carbon.infl', '例如依美國 CPI 計算之係數', 'number'), true, 'NGFS 碳價單位為 2010 年美元；係數由你填寫並註明來源')}
      ${field('換算係數來源', inp('s4.carbon.inflSource'))}
      ${field('匯率（新臺幣／美元）', inp('s4.carbon.fx', '', 'number'))}
      ${field('匯率取值日期', inp('s4.carbon.fxDate', '例如 2026-12-31'))}
    </div>
    <h3>情境碳價：自行查詢填入</h3>${ngfsGuide}
    <div class="grid2">${field('NGFS 資料版本', inp('s4.carbon.ngfsVersion', '例如 Phase V（2024-11）'))}${field('查詢日期', inp('s4.carbon.ngfsDate', '例如 2026-12-15'))}${field('模型', inp('s4.carbon.model', '例如 GCAM、MESSAGEix-GLOBIOM、REMIND-MAgPIE（填完整版本號）'))}${field('區域', inp('s4.carbon.region', '例如 World 或模型中涵蓋台灣的區域'))}</div>
    ${priceGrid}
    ${m3inputs ? `<h3>方法三：在地費率路徑</h3>${m3inputs}${field('路徑依據與來源', area('s4.carbon.m3source', '例如：依環境部公告之費率調整規劃或國家減量目標推估，須註明來源', 2))}` : ''}
    <h3>試算結果</h3>${table || '<p class="empty">請先選擇 NGFS 情境與試算年份，並填入情境碳價</p>'}
    <h3>採用的轉譯方法</h3><div class="grid2">${field('採用方法', sel('s4.carbon.chosen', METHODS.map((m) => ({ v: m.v, label: m.label }))), false)}${c.chosen ? field('採用理由', area('s4.carbon.chosenReason', '', 2)) : ''}</div>
    <p class="hint">選定後，方法、參數與來源會自動寫入草稿 22(b)(ii)(1)。</p></section>`;
}

// ── 步驟五 ──
function renderS5() {
  const s = C.STEPS[4];
  const kv = keyVars(st);
  const segs = st.s1.segments;
  const mats = st.s4.scen.map((sc) => {
    const head = `<tr><th>關鍵不確定性 ＼ 價值鏈環節</th>${segs.map((g) => `<th>${esc(g.name)}</th>`).join('')}</tr>`;
    const body = kv.map((v) => `<tr><td><b>${esc(v.name)}</b></td>${segs.map((g) => {
      const p = `s5.matrix.${sc.id}.${v.id}.${g.id}`;
      return `<td class="cell">${sel(`${p}.dir`, ['不利', '有利', '無影響'], '方向')}${get(`${p}.dir`) && get(`${p}.dir`) !== '無影響' ? sel(`${p}.mag`, ['高', '中', '低'], '量級') + sel(`${p}.acct`, C.ACCOUNTS, '財報科目') : ''}</td>`;
    }).join('')}</tr>`).join('');
    return `<h3>${esc(scenName(sc))}</h3><div class="tablewrap"><table class="ws matrix">${head}${body}</table></div>`;
  }).join('');
  const noRegret = st.s5.noRegret.map((_, i) => `<div class="row">${inp(`s5.noRegret.${i}`, '例如：能源效率提升')}<button class="x" data-action="del" data-list="s5.noRegret" data-i="${i}">×</button></div>`).join('');
  const conds = st.s5.cond.map((_, i) => `<div class="row3">${inp(`s5.cond.${i}.action`, '行動')}${sel(`s5.cond.${i}.varId`, kv.map((v) => ({ v: v.id, label: v.name })), '觸發變數')}${inp(`s5.cond.${i}.threshold`, '門檻值')}<button class="x" data-action="del" data-list="s5.cond" data-i="${i}">×</button></div>`).join('');
  return `${stepHead(s)}
  <section class="card"><h2>衝擊矩陣</h2><p class="hint">每個情境一張。逐格判斷影響方向，不利或有利者再標量級與對應財報科目。</p>
    ${kv.length && st.s4.scen.length ? mats : '<p class="empty">需先完成步驟三的關鍵不確定性與步驟四的情境</p>'}
    ${field('未量化原因', area('s5.unquantReason', '本工具第一版以高中低標示量級；依第 19 段，未提供量化資訊時應說明原因', 2))}</section>
  <section class="card"><h2>調整能力（第 22 段(a)(iii)）</h2>
    ${field('財務資源', area('s5.finance', '最不利的情境發生時，公司的現金、融資額度與資本支出預算，是否足以支應必要的轉型或調適投資而不影響正常營運？'))}
    ${field('資產彈性', area('s5.assets', '主要設備與廠房能否在情境要求的時間內改造、轉用或汰換？使用年限還很長的高碳設備，就是彈性最低的資產。'))}
    ${field('調適與減緩投資', area('s5.invest', '已投入或規劃中的節能改善、綠電採購、防洪設施等措施，在各情境下能抵銷多少衝擊？'))}</section>
  <section class="card"><h2>因應行動（第 14 段）</h2>
    <h3>無悔行動<em>必</em></h3>${noRegret}<button data-action="add-noregret">＋ 新增</button>
    <h3>條件行動與觸發條件</h3>${conds}<button data-action="add-cond">＋ 新增</button></section>
  <section class="card"><h2>韌性結論</h2>${field('韌性結論', area('s5.conclusion', '說明在哪個情境下、靠哪些財務資源或資產彈性撐住；撐不住的地方有沒有能力調整', 6))}</section>`;
}

// ── 產出頁 ──
function renderOut() {
  const d = buildDraft(st);
  const missing = d.filter((x) => x.missing.length).length;
  return `<header class="stephead"><div class="kicker">產出</div><h1>第 22 段揭露草稿與佐證底稿</h1>
    <p class="lead">草稿只用你填入的內容逐款組裝；欄位空白時該款標為缺漏，工具不會以預設文字補上。目前 ${d.length} 款中有 ${missing} 款尚缺資料。點任一款可展開內容，完整全文請匯出 Word 檢視。</p>
    <div class="actions"><button data-action="docx-draft">匯出草稿（Word）</button><button data-action="docx-evidence">匯出佐證底稿（Word）</button><button data-action="json" class="ghost">匯出 JSON 備份</button></div></header>
    <div class="outlist">${d.map((x) => `<details class="clauseout ${x.missing.length ? 'missing' : ''}" ${x.missing.length ? 'open' : ''}>
      <summary><span class="code">22${esc(x.code)}</span><span class="ttl">${esc(x.title)}</span>${x.missing.length ? `<span class="st todo">尚缺 ${x.missing.length} 項</span>` : '<span class="st done">完成</span>'}</summary>
      <div class="body">${x.text ? `<p>${esc(x.text).replace(/\n/g, '<br>')}</p>` : ''}
      ${x.missing.length ? `<div class="gap">尚缺：${x.missing.map(esc).join('；')}</div>` : ''}
      <div class="src">來源：${esc(x.source)}</div></div></details>`).join('')}</div>`;
}

// ── 版面 ──
function stepStatus(r, id) {
  if (id === 'out') return '';
  const x = r[id];
  return x.missing.length ? 'todo' : 'done';
}
function prevStep(id) { const i = PAGES.findIndex((p) => p.id === id); return i > 0 ? PAGES[i - 1].id : null; }

function render() {
  const r = check(st);
  const nav = PAGES.map((p) => `<a href="#${p.id}" class="${p.id === page ? 'on' : ''} ${stepStatus(r, p.id)}"><span>${esc(p.label)}</span>${p.sub ? `<small>${esc(p.sub)}</small>` : ''}</a>`).join('');
  const body = { s0: renderS0, s1: renderS1, s2: renderS2, s3: renderS3, s4: renderS4, s5: renderS5, out: renderOut }[page]();
  const prev = prevStep(page);
  const locked = page !== 's0' && page !== 'out' && prev && r[prev].missing.length > 0;
  document.getElementById('nav').innerHTML = nav;
  document.getElementById('main').innerHTML = `${locked ? `<div class="lockbar">上一步驟尚有必填欄位未完成，本頁目前僅供瀏覽，無法填寫。<a href="#${prev}">回到上一步</a></div>` : ''}<fieldset ${locked ? 'disabled' : ''}>${body}</fieldset>`;
  renderPanel(r);
  const imp = document.getElementById('importfile');
  if (imp) imp.addEventListener('change', importJson);
}

function renderPanel(r = check(st)) {
  const el = document.getElementById('panel');
  if (!el) return;
  if (page === 'out') { el.innerHTML = ''; return; }
  const x = r[page];
  el.innerHTML = `<h4>本頁檢核</h4>
    ${x.missing.length ? `<div class="miss"><b>尚缺 ${x.missing.length} 項必填</b><ul>${x.missing.slice(0, 30).map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div>` : '<div class="ok">必填欄位已完成</div>'}
    ${x.warn.length ? `<div class="warns"><b>提醒</b><ul>${x.warn.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
    ${page !== 's0' ? `<div class="outp"><b>本步產出</b><p>${esc(C.STEPS.find((s) => s.id === page).output)}</p></div>` : ''}`;
  // 記錄提醒（佐證底稿用）
  x.warn.forEach((w) => { if (!st.log.some((l) => l.rule === w && l.step === page)) logEvent(page, w, '顯示提醒'); });
  const navR = document.querySelectorAll('#nav a');
  navR.forEach((a) => { const id = a.getAttribute('href').slice(1); a.classList.remove('todo', 'done'); const s = stepStatus(r, id); if (s) a.classList.add(s); });
}

// ── 事件 ──
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.path) { set(t.dataset.path, t.value); persist(); renderPanel(); }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.multi) {
    const arr = new Set(get(t.dataset.multi) || []);
    t.checked ? arr.add(t.value) : arr.delete(t.value);
    set(t.dataset.multi, [...arr]); persist(); render(); return;
  }
  if (t.dataset.pathBool) { set(t.dataset.pathBool, t.checked); persist(); render(); return; }
  if (t.dataset.select) { const it = st.s2.items.find((i) => i.id === t.dataset.select); it.selected = t.checked; logEvent('s2', `勾選「${it.name}」`, t.checked ? '進入步驟三' : '取消'); persist(); render(); return; }
  if (t.tagName === 'SELECT' && t.dataset.path) {
    if (/s3\.vars\.\d+\.override$/.test(t.dataset.path) && t.value) logEvent('s3', `覆寫分流：${get(t.dataset.path.replace('.override', '.name'))}`, t.value);
    render();
  }
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const a = b.dataset.action;
  if (a === 'del') { const list = get(b.dataset.list); list.splice(Number(b.dataset.i), 1); }
  if (a === 'add-seg') st.s1.segments.push({ id: uid(), name: '', locations: '', share: '', resources: [], resourcesOther: '', dept: '', note: '' });
  if (a === 'add-item' || a === 'add-item2') st.s2.items.push({ id: uid(), name: '', type: '', segId: '', impact: '', timing: [], basis: '', round: a === 'add-item2' ? 2 : 1, selected: false });
  if (a === 'add-var') st.s3.vars.push({ id: uid(), name: '', riskIds: [], cat: '', impact: '', uncert: '', override: '', overrideReason: '', indicator: '' });
  if (a === 'add-scen') st.s4.scen.push({ id: uid(), libId: '', customName: '', customSource: '', use: '', pairId: '', pairReason: '', reason: '', varIds: [], values: {}, narrative: '', horizon: [] });
  if (a === 'add-noregret') st.s5.noRegret.push('');
  if (a === 'add-cond') st.s5.cond.push({ action: '', varId: '', threshold: '' });
  if (a === 'reset') { if (!confirmReset()) return; st = blank(); }
  if (a === 'json') return downloadJson();
  if (a === 'docx-draft') return exportDraftDocx(st, buildDraft(st));
  if (a === 'docx-evidence') return exportEvidenceDocx(st, buildDraft(st), check(st));
  persist(); render();
});

function confirmReset() {
  const el = document.getElementById('resetconfirm');
  if (el.dataset.armed === '1') { el.dataset.armed = ''; el.textContent = ''; return true; }
  el.dataset.armed = '1';
  el.textContent = '再按一次「清空重來」確認清除所有內容（建議先匯出 JSON 備份）。';
  return false;
}

function downloadJson() {
  const blob = new Blob([JSON.stringify(st, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `IFRS-S2_scenario_backup_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.json`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
async function importJson(e) {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const obj = JSON.parse(await f.text());
    if (!obj.meta || !obj.s1) throw new Error('格式不符');
    st = Object.assign(blank(), obj);
    await save(KEY, st); render(); flash('已匯入');
  } catch (err) { flash('匯入失敗：檔案格式不符'); }
}

window.addEventListener('hashchange', () => { page = location.hash.slice(1) || 's0'; if (!PAGES.some((p) => p.id === page)) page = 's0'; render(); window.scrollTo(0, 0); });

(async function init() {
  const saved = await load(KEY).catch(() => null);
  if (saved) st = Object.assign(blank(), saved);
  page = location.hash.slice(1) || 's0';
  if (!PAGES.some((p) => p.id === page)) page = 's0';
  render();
})();
