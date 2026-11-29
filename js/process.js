// ============================================================
// 工序成本（Section C）
// 沿用旧表「单项目多层核价」的工序模板与牌价，修正已知 bug
// ============================================================

// 版式 → 印工数量折算系数
function layoutFactor(layout) {
  if (layout === '自翻版') return 2;
  return 1; // 正反版 / 单面版
}

// 工序定义
// type:
//   simple     金额 = base(数量) × unit          —— base 由客户填「数量」（版数/套数/块数）
//   yingong    印工：起步价 + 超3000印张加印费（base=起步价牌价，数量由版式折算）
//   area       金额 = 印张总面积 × faces(面数) × unit，下限
//   impression 金额 = 印张数 × unit，下限
//   order      金额 = 订单 × unit，下限
//   perUnit    金额 = base(贴/折数) × unit × 订单，下限 —— base 由客户填
//   box        金额 = 订单 ÷ base(每单位本数) × unit，下限 —— base 由客户填
//   transport  金额 = base(车次) × unit           —— base 由客户填
//   plastic    金额 = 订单 × unit
// 带 qtyLabel 的工序：勾选后显示「数量」输入框（客户填数量，覆盖 base 默认值）。
// unit=0 的工序为「按当次询价」：勾选后显示「单价」输入框。
const PROCESSES = [
  { key: 'ctp-big',    name: 'CTP大版',     type: 'simple',     unit: 20,   min: 0,   base: 0,   qtyLabel: '版数' },
  { key: 'ctp-small',  name: 'CTP小版',     type: 'simple',     unit: 30,   min: 0,   base: 0,   qtyLabel: '版数' },
  { key: 'yingong',    name: '印工',        type: 'yingong',    unit: 18,   min: 0,   base: 300,  baseLabel: '起步价' },
  { key: 'guang-you',  name: '上光油',      type: 'area',       unit: 0.15, min: 100, faces: 1 },
  { key: 'ya-you',     name: '上哑油',      type: 'area',       unit: 0.25, min: 100, faces: 1 },
  { key: 'guang-mo',   name: '覆光膜',      type: 'area',       unit: 0.55, min: 100, faces: 2 },
  { key: 'ya-mo',      name: '覆哑膜',      type: 'area',       unit: 0.45, min: 100, faces: 2 },
  { key: 'dao-mo',     name: '刀模',        type: 'simple',     unit: 500,  min: 0,   base: 1,   qtyLabel: '套数' },
  { key: 'ya-hen',     name: '压痕',        type: 'impression', unit: 0.05, min: 100 },
  { key: 'mo-qie',     name: '模切',        type: 'impression', unit: 0.08, min: 100 },
  { key: 'cai-bai',    name: '裁切-白料',   type: 'impression', unit: 0.003, min: 100 },
  { key: 'cai-cheng',  name: '裁切-成品',   type: 'order',      unit: 0.05, min: 100 },
  { key: 'zhe-ye',     name: '折页',        type: 'perUnit',    unit: 0.008, min: 150, base: 0,   qtyLabel: '折数/本' },
  { key: 'qi-ma-ding', name: '骑马钉',      type: 'perUnit',    unit: 0.05, min: 150, base: 0,   qtyLabel: '贴数/本' },
  { key: 'quan-jian',  name: '全检(H)',     type: 'order',      unit: 0.02, min: 100 },
  { key: 'bao-zhi',    name: '包纸+扎',     type: 'order',      unit: 0.02, min: 100 },
  { key: 'zhi-xiang',  name: '纸箱+标签',   type: 'box',        unit: 5,    min: 100, base: 300,  qtyLabel: '每箱本数' },
  { key: 'ka-ban',     name: '卡板',        type: 'box',        unit: 40,   min: 0,   base: 30000, qtyLabel: '每板本数' },
  { key: 'che-yun',    name: '车运输',      type: 'transport',  unit: 100,  min: 0,   base: 1,   qtyLabel: '车次' },
  // 委外
  { key: 'zhan-he',    name: '粘盒',        type: 'order',      unit: 0.15, min: 400 },
  { key: 'suo-xian',   name: '锁线胶装',    type: 'perUnit',    unit: 0.12, min: 450, base: 0,   qtyLabel: '贴数/本' },
  { key: 'wu-xian',    name: '无线胶装',    type: 'perUnit',    unit: 0.08, min: 300, base: 0,   qtyLabel: '贴数/本' },
  { key: 'man-ban-uv', name: '满版UV',      type: 'impression', unit: 0,    min: 400 }, // 询价
  { key: 'biao-zhi',   name: '裱纸',        type: 'impression', unit: 0,    min: 400 }, // 询价
  { key: 'tang-jin',   name: '烫金',        type: 'impression', unit: 0,    min: 500 }, // 询价
  { key: 'tang-jin-ban', name: '烫金版',    type: 'simple',     unit: 0,    min: 0,   base: 1,   qtyLabel: '块数' }, // 询价
  { key: 'ao-tu',      name: '凹凸',        type: 'impression', unit: 0,    min: 400 }, // 询价
  { key: 'ao-tu-ban',  name: '凹凸版',      type: 'simple',     unit: 0,    min: 0,   base: 1,   qtyLabel: '块数' }, // 询价
  { key: 'mo-qie-dai', name: '模切+制袋',   type: 'order',      unit: 0,    min: 100 }, // 询价
  { key: 'tie-chuang', name: '贴窗',        type: 'order',      unit: 0,    min: 100 }, // 询价
  { key: 'su-feng',    name: '塑封',        type: 'plastic',    unit: 0.04, min: 0 },
];

// 委外工序 key（用于委外成本汇总）
const OUTSOURCE_KEYS = ['zhan-he', 'suo-xian', 'wu-xian', 'man-ban-uv', 'biao-zhi', 'tang-jin', 'tang-jin-ban', 'ao-tu', 'ao-tu-ban', 'mo-qie-dai', 'tie-chuang', 'su-feng'];

// 默认启用的工序（全部不勾选，由客户按需勾选）
const DEFAULT_ENABLED = [];

/**
 * 计算各工序金额
 * @param {object} ctx 上下文
 *   orderQty, tieShu, colorCount, layout, yinZhang, totalArea
 * @param {Array} enabled 启用的工序 key 数组
 * @param {object} unitOverrides 单价覆盖 {key: 单价}（各工序实际价，印工=加印费）
 * @param {object} qtyOverrides  数量覆盖 {key: 数量}（simple/perUnit/box/transport）
 * @param {object} facesOverrides 面积类面数覆盖 {key: 1单面|2双面}
 * @param {object} baseOverrides 印工起步价覆盖 {key: 起步价}
 * @returns {Array} [{key, name, isOutsource, amount, perUnitCost}]
 */
function computeProcesses(ctx, enabled, unitOverrides, qtyOverrides, facesOverrides, baseOverrides) {
  const qty = ctx.orderQty;
  const enabledSet = new Set(enabled || []);
  const ov = unitOverrides || {};
  const qv = qtyOverrides || {};
  const fv = facesOverrides || {};
  const bv = baseOverrides || {};
  const out = [];
  for (const p of PROCESSES) {
    let amount = 0;
    if (!enabledSet.has(p.key)) {
      out.push({ key: p.key, name: p.name, isOutsource: OUTSOURCE_KEYS.indexOf(p.key) >= 0, amount: 0, perUnitCost: 0 });
      continue;
    }
    const unit = (ov[p.key] != null && !isNaN(Number(ov[p.key]))) ? Number(ov[p.key]) : p.unit;
    const base = (qv[p.key] != null && qv[p.key] !== '' && !isNaN(Number(qv[p.key]))) ? Number(qv[p.key]) : (p.base || 0);
    const faces = (fv[p.key] != null && !isNaN(Number(fv[p.key]))) ? Number(fv[p.key]) : (p.faces || 1);
    switch (p.type) {
      case 'simple':
        amount = base * unit;
        break;
      case 'yingong': {
        const yinGongQty = ctx.yinZhang * layoutFactor(ctx.layout);
        const impression = yinGongQty / ctx.tieShu;
        const startPrice = (bv[p.key] != null && !isNaN(Number(bv[p.key]))) ? Number(bv[p.key]) : p.base;
        const start = (startPrice / 4) * ctx.colorCount * (ctx.colorCount > 0 ? 1 : 0) * ctx.tieShu;
        const extra = impression > 3000 ? (impression - 3000) * (unit / 1000) * ctx.colorCount * ctx.tieShu : 0;
        amount = start + extra;
        break;
      }
      case 'area':
        amount = ctx.totalArea * faces * unit;
        if (amount > 0 && amount < p.min) amount = p.min;
        break;
      case 'impression':
        amount = ctx.yinZhang * unit;
        if (amount > 0 && amount < p.min) amount = p.min;
        break;
      case 'order':
        amount = qty * unit;
        if (amount > 0 && amount < p.min) amount = p.min;
        break;
      case 'perUnit':
        amount = base * unit * qty;
        if (amount > 0 && amount < p.min) amount = p.min;
        break;
      case 'box':
        if (base > 0 && unit > 0) {
          amount = qty / base * unit;
          if (amount > 0 && amount < p.min) amount = p.min;
        }
        break;
      case 'transport':
        amount = base * unit;
        break;
      case 'plastic':
        amount = qty * unit;
        break;
    }
    if (unit <= 0 && p.type !== 'box' && p.type !== 'yingong') amount = 0;
    out.push({
      key: p.key,
      name: p.name,
      isOutsource: OUTSOURCE_KEYS.indexOf(p.key) >= 0,
      amount: amount,
      perUnitCost: qty > 0 ? amount / qty : 0,
    });
  }
  return out;
}

// Node 环境导出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { PROCESSES, OUTSOURCE_KEYS, DEFAULT_ENABLED, computeProcesses, layoutFactor };
}
