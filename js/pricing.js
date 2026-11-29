// ============================================================
// 拼版搜索 + 纸张成本链
// 模数 = 一张全开纸（按开数切完、排完版后）总共能印的商品数
// 成本一律按全开纸面积计算
// ============================================================

// 全开纸规格
const PAPER_SPECS = [
  { name: '正度', w: 787, h: 1092 },
  { name: '大度', w: 889, h: 1194 },
];

// 遍历的开数上限
const MAX_KAI = 64;

/**
 * 生成某全开纸所有开度纸候选（标准开法：全开纸按开数 a×b 网格切开）
 * @param {number} paperW 全开纸宽
 * @param {number} paperH 全开纸高
 * @param {number} maxKai 最大开数
 * @returns {Array<{kai:number, w:number, h:number}>}
 */
function kaiDuSizes(paperW, paperH, maxKai) {
  const seen = new Set();
  const result = [];
  for (let N = 1; N <= maxKai; N++) {
    for (let a = 1; a * a <= N; a++) {
      if (N % a !== 0) continue;
      const b = N / a;
      for (const [wa, hb] of [[a, b], [b, a]]) {
        const w = paperW / wa;
        const h = paperH / hb;
        const key = Math.round(w * 100) + 'x' + Math.round(h * 100);
        if (!seen.has(key)) {
          seen.add(key);
          result.push({ kai: N, w, h });
        }
      }
    }
  }
  return result;
}

/**
 * 拼版搜索：遍历 正度/大度 × 各开数，取「每商品纸张成本最低」
 * @param {number} productW 商品展开宽（mm）
 * @param {number} productH 商品展开高（mm）
 * @param {number} gram 克重（g/m²）
 * @param {number} tonPrice 吨价（元/吨）
 * @returns {object|null} 最优拼版结果
 */
function findBestImposition(productW, productH, gram, tonPrice, papers) {
  const specs = (Array.isArray(papers) && papers.length) ? papers : PAPER_SPECS;
  let best = null;
  for (const paper of specs) {
    const paperCost = paper.w * paper.h * gram * tonPrice / 1e12; // 一张全开纸成本（元）
    for (const kd of kaiDuSizes(paper.w, paper.h, MAX_KAI)) {
      const perKai = maxPack(kd.w, kd.h, productW, productH);
      if (perKai <= 0) continue;
      const moshu = perKai * kd.kai; // 模数 = 每开排数 × 开数
      const costPerUnit = paperCost / moshu; // 每商品纸张成本
      if (!best || costPerUnit < best.costPerUnit) {
        best = {
          paperName: paper.name,
          paperW: paper.w,
          paperH: paper.h,
          kai: kd.kai,
          sheetW: kd.w,
          sheetH: kd.h,
          perKai,       // 每开排数
          moshu,        // 模数
          paperCost,    // 一张全开纸成本
          costPerUnit,  // 每商品纸张成本
        };
      }
    }
  }
  return best;
}

/**
 * 纸张成本链
 * @param {object} o
 *   orderQty 订单数量
 *   moshu 模数, kai 开数, tieShu 贴数
 *   colorCount 正反总色数, wastePerColor 放损数/色令
 *   gram 克重, tonPrice 吨价
 *   paperW/paperH 全开纸宽高, pressW/pressH 上机长宽（= 展开尺寸）
 * @returns {object} 成本链各值
 */
function computeCostChain(o) {
  const orderQty = o.orderQty;
  const moshu = o.moshu;
  const kai = o.kai;
  const tieShu = o.tieShu;

  const bigSheetsNoWaste = orderQty / moshu;                    // 大张数量(不含损)
  const yinZhang = bigSheetsNoWaste * tieShu;                   // 印张数量 = 订单÷模数×贴数
  const waste = yinZhang * 0.005 + o.colorCount * o.wastePerColor * tieShu; // 放损总数
  const bigSheetsWithWaste = (yinZhang + waste) / kai;          // 大张数量(含损)

  const paperArea = o.paperW * o.paperH;                        // 全开纸面积 mm²
  const tonnage = o.gram * paperArea * bigSheetsWithWaste / 1e12;          // 吨位（吨）
  const paperAmount = paperArea * o.gram * o.tonPrice * bigSheetsWithWaste / 1e12; // 纸张金额（元）
  const perSheetPrice = bigSheetsWithWaste > 0 ? paperAmount / bigSheetsWithWaste : 0; // 单张纸价格

  const pressW = o.pressW; // 上机长 = 展开长（成品 + 出血），由调用方传入
  const pressH = o.pressH; // 上机宽 = 展开宽
  const yinZhangArea = pressW * pressH / 1e6;          // 印张单面面积（m²）= 上机长 × 上机宽
  const totalArea = pressW * pressH * orderQty / 1e6;  // 印张总面积（m²）= 展开面积 × 订单

  return {
    bigSheetsNoWaste,
    yinZhang,
    waste,
    bigSheetsWithWaste,
    tonnage,
    paperAmount,
    perSheetPrice,
    pressW,
    pressH,
    yinZhangArea,
    totalArea,
  };
}

// Node 环境导出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { PAPER_SPECS, MAX_KAI, kaiDuSizes, findBestImposition, computeCostChain };
}
