// 第 22 段草稿組裝（規格書柒）。只拼接使用者填入的內容，空白即標為缺漏，絕不以預設文字補上。
import { ASSUMPTION_CATS, RISK_TYPES } from './content.js';
import { libOf, scenName, keyVars, commonVars, triage } from './rules.js';
import { draftText as carbonText } from './carbon.js';

const f = (v) => v !== undefined && v !== null && String(v).trim() !== '';
// 使用者文字結尾補句號，避免與下一句黏在一起
const S = (v) => { const x = String(v ?? '').trim(); return !x ? '' : /[。！？；.!?]$/.test(x) ? x : x + '。'; };
const USE = { transition: '轉型風險', physical: '實體風險', both: '轉型與實體風險' };
const HZ = { short: '短期', mid: '中期', long: '長期' };

export function buildDraft(st) {
  const out = [];
  const add = (code, title, text, missing, source) => out.push({ code, title, text, missing: missing.filter(Boolean), source });
  const sc = st.s4.scen;
  const kv = keyVars(st);
  const s5 = st.s5;

  add('(a)(i)', '評估結果對策略與商業模式之意涵及因應',
    [S(s5.conclusion),
      s5.noRegret.filter(f).length ? `無論情境如何均將推動之無悔行動：${s5.noRegret.filter(f).join('；')}。` : '',
      s5.cond.filter((c) => f(c.action)).length ? '僅於特定情境啟動之行動與觸發條件：' + s5.cond.filter((c) => f(c.action)).map((c) => `${c.action}（當「${st.s3.vars.find((v) => v.id === c.varId)?.name || '未指定變數'}」達到${c.threshold || '未填門檻'}時啟動）`).join('；') + '。' : '',
    ].filter(f).join(''),
    [!f(s5.conclusion) && '步驟五 韌性結論', !s5.noRegret.some(f) && '步驟五 無悔行動'], '步驟五：韌性結論、無悔行動、條件行動');

  add('(a)(ii)', '重大不確定領域',
    kv.length ? '本公司於氣候韌性評估中考量之重大不確定領域如下：' + kv.map((v) => `${v.name}（${ASSUMPTION_CATS.find((c) => c.v === v.cat)?.label || ''}）`).join('、') + '。' : '',
    [!kv.length && '步驟三 分流為關鍵不確定性之變數'], '步驟三：分流結果');

  add('(a)(iii)(1)', '既有財務資源之可得性與彈性', S(s5.finance), [!f(s5.finance) && '步驟五 財務資源'], '步驟五：財務資源');
  const assetRes = st.s1.segments.filter((s) => s.resources.length).map((s) => `${s.name}（關鍵資源：${s.resources.map((r) => (r === '其他' ? s.resourcesOther : r)).join('、')}）`).join('；');
  add('(a)(iii)(2)', '資產重新部署、轉用、升級或除役之能力', [S(s5.assets), f(s5.assets) && assetRes ? `分析涵蓋之價值鏈環節與關鍵資源：${assetRes}。` : ''].filter(f).join(''), [!f(s5.assets) && '步驟五 資產彈性'], '步驟五：資產彈性；步驟一：關鍵資源');
  add('(a)(iii)(3)', '減緩、調適與韌性投資之影響', S(s5.invest), [!f(s5.invest) && '步驟五 調適與減緩投資'], '步驟五：調適與減緩投資');

  add('(b)(i)(1)', '所使用之情境及其來源',
    sc.length ? '本公司採用之氣候相關情境：' + sc.map((s) => `${scenName(s)}（來源：${s.libId === 'custom' ? s.customSource || '未填' : libOf(s)?.source || ''}）`).join('、') + '。' : '',
    [!sc.length && '步驟四 情境'], '步驟四：情境名稱與參數庫來源');

  add('(b)(i)(2)', '是否涵蓋多元情境',
    sc.length ? (sc.length > 1 ? `分析涵蓋 ${sc.length} 個情境。` : '分析僅採用單一情境。') : '', [!sc.length && '步驟四 情境'], '步驟四：情境數量（系統判斷）');

  add('(b)(i)(3)', '情境與轉型或實體風險之關聯',
    sc.filter((s) => s.use).map((s) => `${scenName(s)}用於評估${USE[s.use]}`).join('；') + (sc.some((s) => s.use) ? '。' : ''),
    sc.filter((s) => !s.use).map((s) => `步驟四「${scenName(s)}」用途`).concat(!sc.length ? ['步驟四 情境'] : []), '步驟四：用途；步驟二：風險類型');

  const aligned = sc.filter((s) => libOf(s)?.aligned === true);
  const unknown = sc.filter((s) => libOf(s)?.aligned === null || s.libId === 'custom');
  add('(b)(i)(4)', '是否使用與最新國際氣候協議一致之情境',
    sc.length ? (aligned.length ? `分析包含與最新國際氣候協議一致之情境：${aligned.map(scenName).join('、')}。` : '分析未使用與最新國際氣候協議一致之情境。') + (unknown.length ? `自訂情境（${unknown.map(scenName).join('、')}）是否一致，請依其設定自行說明。` : '') : '',
    [!sc.length && '步驟四 情境'], '步驟四：情境類別（系統判斷，揭露「是否」而非要求）');

  add('(b)(i)(5)', '所選情境與評估韌性相關之理由',
    sc.map((s) => {
      const vs = s.varIds.map((id) => st.s3.vars.find((v) => v.id === id)?.name).filter(Boolean);
      return [`${scenName(s)}：${S(s.reason)}`, vs.length ? `此情境用於拉開「${vs.join('」「')}」等關鍵不確定性。` : '', f(s.pairReason) ? `與配對情境之升溫水準不同，理由：${s.pairReason}。` : ''].join('');
    }).join('\n'),
    sc.filter((s) => !f(s.reason)).map((s) => `步驟四「${scenName(s)}」選擇理由`).concat(!sc.length ? ['步驟四 情境'] : []), '步驟四：選擇理由、對應之關鍵不確定性、配對理由');

  const H = st.s2.horizons;
  const hzText = ['short', 'mid', 'long'].filter((k) => f(H[k].years)).map((k) => `${HZ[k]}為${H[k].years}（連結${H[k].link === '其他' ? H[k].linkOther : H[k].link}）`).join('；');
  add('(b)(i)(6)', '時間範圍',
    hzText ? `本公司定義${hzText}。` + (sc.some((s) => s.horizon.length) ? '各情境分析之時間範圍：' + sc.map((s) => `${scenName(s)}涵蓋${s.horizon.map((h) => HZ[h]).join('、')}`).join('；') + '。' : '') : '',
    [!hzText && '步驟二 短中長期定義'], '步驟二：短中長期定義；步驟四：時間範圍');

  add('(b)(i)(7)', '營運範圍', S(st.s1.scope), [!f(st.s1.scope) && '步驟一 分析營運範圍'], '步驟一：分析營運範圍');

  ASSUMPTION_CATS.forEach((c) => {
    const vars = st.s3.vars.filter((v) => v.cat === c.v && triage(v) !== '不納入');
    const na = st.s3.na[c.v];
    let text = '';
    if (vars.length) {
      text = vars.map((v) => {
        const t = triage(v);
        const vals = sc.filter((s) => s.varIds.includes(v.id) && f(s.values[v.id])).map((s) => `${scenName(s)}：${s.values[v.id]}`);
        return `${v.name}（${t}${f(v.indicator) ? `；可觀察指標與來源：${v.indicator}` : ''}）${vals.length ? '，' + vals.join('；') : ''}`;
      }).join('。') + '。';
    } else if (na?.checked) text = `本類假設經考量後不適用，理由：${na.reason}。`;
    if (c.v === '1' && st.s4.carbon.chosen) text += carbonText(st);
    add(`(b)(ii)${c.label.slice(0, 3)}`, `關鍵假設：${c.label.slice(4)}`, text, [!f(text) && `步驟三 ${c.label}之驅動變數，或勾選不適用並填理由`], '步驟三：共同假設與情境變數' + (c.v === '1' ? '；步驟四：碳費轉譯方法' : ''));
  });

  add('(b)(iii)', '執行分析之報導期間',
    f(st.meta.period) ? `本次韌性評估於${st.meta.period}報導期間執行` + (st.meta.mode === '續年' && f(st.meta.analysisYear) ? `，所依據之情境分析執行於${st.meta.analysisYear}；本年度以當年策略、資產與財務狀況重新檢視其結論。` : '。') : '',
    [!f(st.meta.period) && '起始頁 報導期間', st.meta.mode === '續年' && !f(st.meta.analysisYear) && '起始頁 情境分析執行年度'], '起始頁：報導期間、首次或續年');
  return out;
}

export function riskTypeLabel(v) { return RISK_TYPES.find((t) => t.v === v)?.label || ''; }
export { commonVars };
