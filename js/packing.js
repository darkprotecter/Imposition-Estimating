// ============================================================
// 2D 装箱：相同矩形商品在容器（开度纸）内的最大摆放数量
// 允许 90° 旋转，且每商品可独立旋转（混合摆放）
// 采用「网格 + 一刀两区」的 guillotine 搜索，覆盖常见最优布局
// ============================================================

/**
 * 计算容器 W×H 内最多能放下多少个 w×h 的商品（可旋转）
 * @param {number} W 容器宽（开度纸宽，mm）
 * @param {number} H 容器高（开度纸高，mm）
 * @param {number} w 商品宽（展开宽，mm）
 * @param {number} h 商品高（展开高，mm）
 * @returns {number} 最大摆放数量（整数）
 */
function maxPack(W, H, w, h) {
  if (w <= 0 || h <= 0) return 0;
  if (W < Math.min(w, h) || H < Math.min(w, h)) return 0;

  const fl = Math.floor;
  let best = 0;

  // 1. 全部横放（不旋转）
  best = Math.max(best, fl(W / w) * fl(H / h));

  // 2. 全部竖放（旋转 90°）
  best = Math.max(best, fl(W / h) * fl(H / w));

  // 3. 竖直切一刀：左区竖放 + 右区横放
  //    竖放商品每列宽 h、每列高向排 fl(H/w) 个
  const maxVCols = fl(W / h);
  for (let c = 1; c <= maxVCols; c++) {
    const left = c * fl(H / w);
    const remW = W - c * h;
    const right = fl(remW / w) * fl(H / h);
    best = Math.max(best, left + right);
  }

  // 4. 竖直切一刀：左区横放 + 右区竖放
  const maxHCols = fl(W / w);
  for (let c = 1; c <= maxHCols; c++) {
    const left = c * fl(H / h);
    const remW = W - c * w;
    const right = fl(remW / h) * fl(H / w);
    best = Math.max(best, left + right);
  }

  // 5. 水平切一刀：上区横放 + 下区竖放
  const maxHRows = fl(H / h);
  for (let r = 1; r <= maxHRows; r++) {
    const top = r * fl(W / w);
    const remH = H - r * h;
    const bottom = fl(W / h) * fl(remH / w);
    best = Math.max(best, top + bottom);
  }

  // 6. 水平切一刀：上区竖放 + 下区横放
  const maxVRows = fl(H / w);
  for (let r = 1; r <= maxVRows; r++) {
    const top = r * fl(W / h);
    const remH = H - r * w;
    const bottom = fl(W / w) * fl(remH / h);
    best = Math.max(best, top + bottom);
  }

  return best;
}

// Node 环境导出（浏览器下为全局函数，无需导出）
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { maxPack };
}
