// 前端 Word 匯出（使用 vendor/docx.iife.js，MIT License）。
import * as C from './content.js';
import { systemTriage, triage, scenName, libOf } from './rules.js';
import { METHODS, compute } from './carbon.js';

const RED = '922B21', GOLD = 'C8A23C', FONT = 'Microsoft JhengHei';
const HZ = { short: '短期', mid: '中期', long: '長期' };

function D() { return window.docx; }
const t = (text, o = {}) => new (D().TextRun)({ text: String(text ?? ''), font: FONT, size: o.size || 22, bold: o.bold, color: o.color, italics: o.italics });
const p = (text, o = {}) => new (D().Paragraph)({ children: Array.isArray(text) ? text : [t(text, o)], spacing: { after: 120, line: 300 }, alignment: o.align });
const h = (text, level) => new (D().Paragraph)({ children: [t(text, { bold: true, color: RED, size: level === 1 ? 32 : 26 })], spacing: { before: 240, after: 120 } });

function table(head, rows) {
  const { Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle } = D();
  const cell = (txt, isHead) => new TableCell({
    children: String(txt ?? '').split('\n').map((line) => p(line, { bold: isHead, color: isHead ? 'FFFFFF' : undefined, size: 18 })),
    shading: isHead ? { type: ShadingType.CLEAR, fill: RED, color: 'auto' } : undefined,
  });
  const border = { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB' };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
    rows: [new TableRow({ tableHeader: true, children: head.map((x) => cell(x, true)) }), ...rows.map((r) => new TableRow({ children: r.map((x) => cell(x, false)) }))],
  });
}

function cover(st, title) {
  return [
    new (D().Paragraph)({ children: [t(title, { bold: true, size: 36, color: RED })], spacing: { after: 80 }, border: { bottom: { style: D().BorderStyle.SINGLE, size: 12, color: GOLD, space: 4 } } }),
    p(`公司：${st.meta.company || '未填'}　報導期間：${st.meta.period || '未填'}　${st.meta.mode || ''}`),
    p(`產出日期：${new Date().toISOString().slice(0, 10)}　填寫人：${st.meta.preparer || '未填'}　參與部門：${st.meta.departments || '未填'}`),
    p('本文件由「IFRS S2 氣候情境分析引導工具」依使用者填入內容組裝，屬揭露草稿與內部紀錄，不取代企業內部討論與專業判斷。', { size: 18, italics: true, color: '666666' }),
  ];
}

async function download(doc, name) {
  const blob = await D().Packer.toBlob(doc);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/[\\/:*?"<>|]/g, '');
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const fname = (kind) => `IFRS-S2_${kind}_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.docx`;

export async function exportDraftDocx(st, draft) {
  const children = [...cover(st, 'IFRS S2 第 22 段氣候韌性揭露草稿')];
  draft.forEach((x) => {
    children.push(h(`22${x.code}　${x.title}`, 2));
    if (x.text) x.text.split('\n').forEach((line) => children.push(p(line)));
    if (x.missing.length) children.push(p(`【尚缺】${x.missing.join('；')}`, { color: 'C00000', bold: true }));
    children.push(p(`來源：${x.source}`, { size: 16, color: '888888' }));
  });
  await download(new (D().Document)({ sections: [{ children }] }), fname('para22_draft'));
}

export async function exportEvidenceDocx(st, draft, chk) {
  const ch = [...cover(st, 'IFRS S2 氣候情境分析佐證底稿')];
  const typeLbl = (v) => C.RISK_TYPES.find((x) => x.v === v)?.label || '';
  const segName = (id) => st.s1.segments.find((s) => s.id === id)?.name || '';
  const catLbl = (v) => C.ASSUMPTION_CATS.find((c) => c.v === v)?.label || '';

  ch.push(h('一、步驟一：價值鏈地圖', 1));
  ch.push(table(['環節', '主要據點', '營收或成本占比', '關鍵資源', '負責部門', '備註'], st.s1.segments.map((s) => [s.name, s.locations, s.share, s.resources.map((r) => (r === '其他' ? s.resourcesOther : r)).join('、'), s.dept, s.note])));
  ch.push(p(`分析營運範圍：${st.s1.scope || '未填'}`));

  ch.push(h('二、步驟二：氣候入口', 1));
  ch.push(table(['期間', '年數', '連結之規劃期間'], ['short', 'mid', 'long'].map((k) => [HZ[k], st.s2.horizons[k].years, st.s2.horizons[k].link === '其他' ? st.s2.horizons[k].linkOther : st.s2.horizons[k].link])));
  ch.push(p(`影響程度評分門檻：${st.s2.threshold || '未填'}`));
  ch.push(table(['項目', '類型', '落點環節', '影響', '時點', '判斷依據', '輪次', '進入步驟三'], st.s2.items.map((i) => [i.name, typeLbl(i.type), segName(i.segId), i.impact, i.timing.map((x) => HZ[x]).join('、'), i.basis, i.round === 2 ? '第二輪' : '第一輪', i.selected ? '是' : '否'])));

  ch.push(h('三、步驟三：驅動變數與分流紀錄', 1));
  ch.push(table(['驅動變數', '來源風險', '假設類別', '影響', '不確定', '系統建議', '最終分流', '覆寫理由', '可觀察指標與來源'], st.s3.vars.map((v) => [v.name, v.riskIds.map((id) => st.s2.items.find((i) => i.id === id)?.name).filter(Boolean).join('、'), catLbl(v.cat), v.impact, v.uncert, systemTriage(v), triage(v), v.override && v.override !== systemTriage(v) ? v.overrideReason : '', v.indicator])));
  const na = C.ASSUMPTION_CATS.filter((c) => st.s3.na[c.v]?.checked);
  if (na.length) ch.push(table(['不適用之假設類別', '理由'], na.map((c) => [c.label, st.s3.na[c.v].reason])));

  ch.push(h('四、步驟四：情境', 1));
  st.s4.scen.forEach((s) => {
    const L = libOf(s);
    ch.push(h(scenName(s), 2));
    ch.push(table(['項目', '內容'], [
      ['來源', s.libId === 'custom' ? s.customSource : L?.source],
      ['用途', { transition: '轉型風險', physical: '實體風險', both: '兩者' }[s.use] || ''],
      ['配對情境', st.s4.scen.find((x) => x.id === s.pairId) ? scenName(st.s4.scen.find((x) => x.id === s.pairId)) : ''],
      ['配對理由', s.pairReason], ['選擇理由', s.reason], ['時間範圍', s.horizon.map((x) => HZ[x]).join('、')],
      ...s.varIds.map((id) => [`「${st.s3.vars.find((v) => v.id === id)?.name || ''}」方向或數值`, s.values[id]]),
    ]));
    ch.push(p(`情境敘事：${s.narrative || '未填'}`));
  });

  const c = st.s4.carbon;
  if ((c.years || []).length) {
    ch.push(h('五、碳費試算', 1));
    ch.push(p(`參數：基準排放量 ${c.emission || '未填'} 公噸（${c.emissionYear || ''} 年）；排放路徑 ${{ flat: '持平', pct: `每年減少 ${c.pct}%`, custom: '自訂各年數值' }[c.path] || '未填'}；高碳洩漏 ${c.leakage || '未填'}；自主減量計畫 ${c.plan}；NGFS 版本 ${c.ngfsVersion || '未填'}、模型 ${c.model || '未填'}、區域 ${c.region || '未填'}；方法二基準年 ${c.m2base || '未選'}（理由：${c.m2baseReason || '未填'}）；換算係數 ${c.infl || '未填'}（${c.inflSource || ''}）；匯率 ${c.fx || '未填'}（${c.fxDate || ''}）。`));
    const years = c.years.map(Number).sort();
    const rows = [];
    st.s4.scen.filter((s) => libOf(s)?.ngfsKey).forEach((s) => METHODS.forEach((m) => rows.push([scenName(s), m.label, ...years.map((y) => { const r = compute(c, libOf(s).ngfsKey, m.v, y); return r.rate === null ? r.note : `費率 ${Math.round(r.rate)}；碳費 ${r.fee === null ? '—' : Math.round(r.fee).toLocaleString()}${r.note ? `（${r.note}）` : ''}`; })])));
    ch.push(table(['情境', '方法', ...years.map(String)], rows));
    ch.push(p(`採用方法：${METHODS.find((m) => m.v === c.chosen)?.label || '未選'}；理由：${c.chosenReason || '未填'}。方法三路徑依據：${c.m3source || '—'}`));
    const pys = [...new Set([...(c.m2base ? [Number(c.m2base)] : []), ...years])].sort();
    ch.push(p('使用者填入之情境碳價（2010 年美元／公噸 CO2）：', { size: 18 }));
    ch.push(table(['情境', ...pys.map(String)], st.s4.scen.filter((s) => libOf(s)?.ngfsKey).map((s) => [scenName(s), ...pys.map((y) => { const v = c.prices?.[libOf(s).ngfsKey]?.[y]; return v === undefined || v === '' ? '未填' : String(v); })])));
    ch.push(p(`情境碳價來源：NGFS Scenario Explorer（IIASA），https://data.ene.iiasa.ac.at/ngfs/，變數 Price|Carbon，單位 US$2010/t CO2；版本 ${c.ngfsVersion || '未填'}，查詢日期 ${c.ngfsDate || '未填'}。數值由使用者自行查詢填入。`, { size: 18 }));
  }

  ch.push(h('六、步驟五：韌性評估', 1));
  const segs = st.s1.segments;
  st.s4.scen.forEach((s) => {
    const m = st.s5.matrix[s.id] || {};
    const rows = [];
    Object.entries(m).forEach(([vid, bySeg]) => Object.entries(bySeg).forEach(([sid, cell]) => { if (cell.dir) rows.push([st.s3.vars.find((v) => v.id === vid)?.name || '', segs.find((g) => g.id === sid)?.name || '', cell.dir, cell.mag || '', cell.acct || '']); }));
    if (rows.length) { ch.push(h(`衝擊矩陣：${scenName(s)}`, 2)); ch.push(table(['關鍵不確定性', '價值鏈環節', '方向', '量級', '財報科目'], rows)); }
  });
  ch.push(table(['項目', '內容'], [['財務資源', st.s5.finance], ['資產彈性', st.s5.assets], ['調適與減緩投資', st.s5.invest], ['無悔行動', st.s5.noRegret.filter(Boolean).join('\n')], ['條件行動', st.s5.cond.filter((x) => x.action).map((x) => `${x.action}｜${st.s3.vars.find((v) => v.id === x.varId)?.name || ''}｜${x.threshold}`).join('\n')], ['韌性結論', st.s5.conclusion], ['未量化原因', st.s5.unquantReason]]));

  ch.push(h('七、提醒與判斷紀錄', 1));
  ch.push(table(['時間', '步驟', '內容', '處理'], st.log.map((l) => [l.time.replace('T', ' ').slice(0, 16), l.step, l.rule, l.action])));
  const gaps = draft.filter((x) => x.missing.length);
  ch.push(h('八、草稿缺漏清單', 1));
  ch.push(gaps.length ? table(['款次', '尚缺'], gaps.map((x) => [`22${x.code}`, x.missing.join('；')])) : p('無缺漏。'));
  await download(new (D().Document)({ sections: [{ children: ch }] }), fname('scenario_evidence'));
}
