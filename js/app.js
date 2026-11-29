// ============================================================
// 拼版核价系统 — 界面逻辑
// 记录列表 / 编辑表单 / 结果核价单
// ============================================================

const STORAGE_KEY = 'ywxt_simple_v1';

const DEFAULTS = {
  name: '',
  craft: '',
  productW: 0,        // 成品长 mm
  productH: 0,        // 成品宽 mm
  orderQty: 0,        // 订单数量
  pCount: 1,          // P数
  tieShu: 1,          // 印刷贴数
  layout: '正反版',    // 版式
  colorCount: 4,      // 正反总色数
  tonPrice: 6410,     // 吨价 元/吨
  gram: 250,          // 克重 g/m²
  wastePerColor: 150, // 放损数/色令
  factor: 1,          // 系数
  paperMode: 'auto',  // 纸张：auto=自动(正度/大度取最优) | zhengdu | dadu | custom
  customPaperW: 0,    // 自定义纸长 mm（paperMode=custom 时用）
  customPaperH: 0,    // 自定义纸宽 mm
  enabledProcesses: null, // null → 用默认工序集（已改为空）
  unitOverrides: {},  // 单价覆盖 {key: 单价}（实际价/加印费）
  qtyOverrides: {},   // 数量覆盖 {key: 数量}（版数/套数/折数/每箱本数/车次等）
  facesOverrides: {}, // 面积类面数覆盖 {key: 1单面|2双面}
  baseOverrides: {},  // 印工起步价覆盖 {key: 起步价}
};

let state = load();
let editingId = null;

// ---------- 存储 ----------
function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return { records: [] };
}
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function newRecord() {
  const rec = Object.assign({ id: uid(), result: null }, DEFAULTS);
  rec.unitOverrides = {};
  rec.qtyOverrides = {};
  rec.facesOverrides = {};
  rec.baseOverrides = {};
  return rec;
}

function fmt(v, d) {
  if (v === null || v === undefined || isNaN(v)) return '0';
  return Number(v).toFixed(d);
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// 构建工序勾选框（一次性）
// 每个工序都带「单价」输入框（印工=加印费），预填牌价，可改（对应原表「实际价」E列）
// 印工额外带「起步价」输入框；带 qtyLabel 的工序带「数量」；面积类带「单面/双面」
function buildProcessCheckboxes() {
  const box = document.getElementById('process-checkboxes');
  if (!box) return;
  box.innerHTML = PROCESSES.map(function (p) {
    const out = OUTSOURCE_KEYS.indexOf(p.key) >= 0 ? '（委外）' : '';
    const hasQty = !!p.qtyLabel;
    const isArea = p.type === 'area';
    const isYingong = p.type === 'yingong';
    const faceSelect = isArea
      ? '<select class="proc-face" data-key="' + p.key + '" data-default="' + (p.faces || 1) + '" disabled>' +
          '<option value="1">单面</option><option value="2">双面</option>' +
        '</select>'
      : '';
    const baseInput = isYingong
      ? '<input type="number" class="proc-base" data-key="' + p.key + '" data-default="' + (p.base || 0) + '" placeholder="' + escapeHtml(p.baseLabel || '起步价') + '" min="0" step="0.01" value="' + ((p.base > 0) ? p.base : '') + '" disabled>'
      : '';
    const qtyInput = hasQty
      ? '<input type="number" class="proc-qty" data-key="' + p.key + '" data-default="' + (p.base || 0) + '" placeholder="' + escapeHtml(p.qtyLabel) + '" min="0" step="any" value="' + ((p.base > 0) ? p.base : '') + '" disabled>'
      : '';
    const unitInput = '<input type="number" class="proc-unit" data-key="' + p.key + '" data-default="' + (p.unit || 0) + '" placeholder="' + (isYingong ? '加印费' : '单价') + '" min="0" step="0.01" value="' + ((p.unit > 0) ? p.unit : '') + '" disabled>';
    return '<label class="proc-check">' +
      '<input type="checkbox" class="proc-cb" value="' + p.key + '">' +
      '<span>' + escapeHtml(p.name) + out + '</span>' +
      faceSelect + baseInput + qtyInput + unitInput +
    '</label>';
  }).join('');
}

function setProcessCheckboxes(keys) {
  const set = new Set(keys || DEFAULT_ENABLED);
  document.querySelectorAll('.proc-cb').forEach(function (cb) {
    cb.checked = set.has(cb.value);
    const label = cb.parentElement;
    ['proc-face', 'proc-base', 'proc-qty', 'proc-unit'].forEach(function (cls) {
      const el = label.querySelector('.' + cls);
      if (el) el.disabled = !cb.checked;
    });
  });
}

function setUnitOverrides(overrides) {
  const ov = overrides || {};
  document.querySelectorAll('.proc-unit').forEach(function (inp) {
    const def = Number(inp.dataset.default) || 0;
    const v = ov[inp.dataset.key];
    inp.value = (v != null && v !== '') ? v : (def > 0 ? def : '');
  });
}

function setQtyOverrides(overrides) {
  const ov = overrides || {};
  document.querySelectorAll('.proc-qty').forEach(function (inp) {
    const def = Number(inp.dataset.default) || 0;
    const v = ov[inp.dataset.key];
    inp.value = (v != null && v !== '') ? v : (def > 0 ? def : '');
  });
}

function setFacesOverrides(overrides) {
  const ov = overrides || {};
  document.querySelectorAll('.proc-face').forEach(function (sel) {
    const def = Number(sel.dataset.default) || 1;
    const v = ov[sel.dataset.key];
    sel.value = (v != null && v !== '') ? v : def;
  });
}

function setBaseOverrides(overrides) {
  const ov = overrides || {};
  document.querySelectorAll('.proc-base').forEach(function (inp) {
    const def = Number(inp.dataset.default) || 0;
    const v = ov[inp.dataset.key];
    inp.value = (v != null && v !== '') ? v : (def > 0 ? def : '');
  });
}

function readProcessCheckboxes() {
  return Array.prototype.map.call(document.querySelectorAll('.proc-cb:checked'), function (cb) {
    return cb.value;
  });
}

function readUnitOverrides() {
  const ov = {};
  document.querySelectorAll('.proc-unit').forEach(function (inp) {
    const v = parseFloat(inp.value);
    if (!isNaN(v) && v >= 0) ov[inp.dataset.key] = v;
  });
  return ov;
}

function readQtyOverrides() {
  const ov = {};
  document.querySelectorAll('.proc-qty').forEach(function (inp) {
    const v = parseFloat(inp.value);
    if (!isNaN(v) && v >= 0) ov[inp.dataset.key] = v;
  });
  return ov;
}

function readFacesOverrides() {
  const ov = {};
  document.querySelectorAll('.proc-face').forEach(function (sel) {
    const v = parseInt(sel.value, 10);
    if (!isNaN(v)) ov[sel.dataset.key] = v;
  });
  return ov;
}

function readBaseOverrides() {
  const ov = {};
  document.querySelectorAll('.proc-base').forEach(function (inp) {
    const v = parseFloat(inp.value);
    if (!isNaN(v) && v >= 0) ov[inp.dataset.key] = v;
  });
  return ov;
}

// ---------- 视图切换 ----------
function showView(name) {
  ['list', 'edit', 'result'].forEach(function (v) {
    document.getElementById('view-' + v).classList.toggle('hidden', v !== name);
  });
}

// ---------- 列表 ----------
function renderList() {
  const ul = document.getElementById('record-list');
  ul.innerHTML = '';
  if (!state.records.length) {
    ul.innerHTML = '<li class="empty">暂无记录，点击右上角「添加记录」开始</li>';
    return;
  }
  state.records.forEach(function (r) {
    const li = document.createElement('li');
    li.className = 'record-item';
    const name = r.name || '未命名产品';
    const resultLine = r.result
      ? '总金额 ' + fmt(r.result.totalAmount, 2) + ' 元'
      : '未计算';
    li.innerHTML =
      '<div class="record-info">' +
        '<div class="record-name">' + escapeHtml(name) + '</div>' +
        '<div class="record-sub">订单 ' + fmt(r.orderQty, 0) + ' · ' + escapeHtml(resultLine) + '</div>' +
      '</div>' +
      '<div class="record-actions">' +
        '<button class="btn btn-ghost" data-action="open" data-id="' + r.id + '">编辑</button>' +
        '<button class="btn btn-danger" data-action="del" data-id="' + r.id + '">删除</button>' +
      '</div>';
    ul.appendChild(li);
  });
}

// ---------- 编辑 ----------
function renderEdit(id) {
  editingId = id;
  const r = state.records.find(function (x) { return x.id === id; });
  if (!r) return;
  setVal('in-name', r.name);
  setVal('in-craft', r.craft);
  setVal('in-pw', r.productW);
  setVal('in-ph', r.productH);
  setVal('in-qty', r.orderQty);
  setVal('in-pcount', r.pCount);
  setVal('in-tieshu', r.tieShu);
  setVal('in-layout', r.layout);
  setVal('in-color', r.colorCount);
  setVal('in-ton', r.tonPrice);
  setVal('in-gram', r.gram);
  setVal('in-waste', r.wastePerColor);
  setVal('in-factor', r.factor != null ? r.factor : 1);
  setVal('in-paper', r.paperMode || 'auto');
  setVal('in-paper-w', r.customPaperW > 0 ? r.customPaperW : '');
  setVal('in-paper-h', r.customPaperH > 0 ? r.customPaperH : '');
  togglePaperFields(r.paperMode || 'auto');
  setProcessCheckboxes(r.enabledProcesses || null);
  setUnitOverrides(r.unitOverrides || {});
  setQtyOverrides(r.qtyOverrides || {});
  setFacesOverrides(r.facesOverrides || {});
  setBaseOverrides(r.baseOverrides || {});
  showView('edit');
}

function setVal(id, v) {
  const el = document.getElementById(id);
  if (el) el.value = v;
}

// 纸张选项 → 实际拼版纸张范围（返回 null 表示「自动」两种标准纸都试）
function paperSpecFor(mode, w, h) {
  if (mode === 'zhengdu' || mode === 'dadu') {
    const name = mode === 'zhengdu' ? '正度' : '大度';
    const p = PAPER_SPECS.find(function (s) { return s.name === name; });
    return p ? [p] : null;
  }
  if (mode === 'custom') return [{ name: '自定义', w: w, h: h }];
  return null;
}

// 显示/隐藏自定义纸长纸宽输入
function togglePaperFields(mode) {
  const show = mode === 'custom';
  document.getElementById('lbl-paper-w').classList.toggle('hidden', !show);
  document.getElementById('lbl-paper-h').classList.toggle('hidden', !show);
}

function readForm() {
  const num = function (id) {
    const v = parseFloat(document.getElementById(id).value);
    return isNaN(v) ? 0 : v;
  };
  return {
    name: document.getElementById('in-name').value.trim(),
    craft: document.getElementById('in-craft').value.trim(),
    productW: num('in-pw'),
    productH: num('in-ph'),
    orderQty: num('in-qty'),
    pCount: num('in-pcount'),
    tieShu: num('in-tieshu'),
    layout: document.getElementById('in-layout').value,
    colorCount: num('in-color'),
    tonPrice: num('in-ton'),
    gram: num('in-gram'),
    wastePerColor: num('in-waste'),
    factor: num('in-factor'),
    paperMode: document.getElementById('in-paper').value,
    customPaperW: num('in-paper-w'),
    customPaperH: num('in-paper-h'),
  };
}

// ---------- 计算 ----------
function calcAndShow() {
  const data = readForm();
  const enabledProcesses = readProcessCheckboxes();
  const unitOverrides = readUnitOverrides();
  const qtyOverrides = readQtyOverrides();
  const facesOverrides = readFacesOverrides();
  const baseOverrides = readBaseOverrides();
  const rec = state.records.find(function (x) { return x.id === editingId; });
  if (!rec) return;
  Object.assign(rec, data, { enabledProcesses: enabledProcesses, unitOverrides: unitOverrides, qtyOverrides: qtyOverrides, facesOverrides: facesOverrides, baseOverrides: baseOverrides });

  // 展开尺寸 = 成品尺寸 + 2mm 出血
  const expandW = data.productW + 2;
  const expandH = data.productH + 2;

  // 拼版搜索（纸张范围：自动=两种标准纸取最优；指定=只拼指定纸）
  if (data.paperMode === 'custom' && (data.customPaperW <= 0 || data.customPaperH <= 0)) {
    alert('请填写自定义纸张的纸长和纸宽。');
    return;
  }
  const papers = paperSpecFor(data.paperMode, data.customPaperW, data.customPaperH);
  const imp = findBestImposition(expandW, expandH, data.gram, data.tonPrice, papers);

  if (!imp) {
    alert('无法完成拼版：商品展开尺寸超出纸张可排范围，请检查成品尺寸。');
    return;
  }

  // 成本链
  const chain = computeCostChain({
    orderQty: data.orderQty,
    moshu: imp.moshu,
    kai: imp.kai,
    tieShu: data.tieShu,
    colorCount: data.colorCount,
    wastePerColor: data.wastePerColor,
    gram: data.gram,
    tonPrice: data.tonPrice,
    paperW: imp.paperW,
    paperH: imp.paperH,
    pressW: expandW,   // 上机长 = 展开长
    pressH: expandH,   // 上机宽 = 展开宽
  });

  // 工序成本
  const processes = computeProcesses({
    orderQty: data.orderQty,
    tieShu: data.tieShu,
    colorCount: data.colorCount,
    layout: data.layout,
    yinZhang: chain.yinZhang,
    totalArea: chain.totalArea,
  }, enabledProcesses, unitOverrides, qtyOverrides, facesOverrides, baseOverrides);

  // 汇总：纸张单本价 + 各工序单本价之和 → 单价 × 系数 → 总金额
  const paperPerUnit = data.orderQty > 0 ? chain.paperAmount / data.orderQty : 0;
  const processPerUnitSum = processes.reduce(function (s, p) { return s + p.perUnitCost; }, 0);
  const unitPrice = (paperPerUnit + processPerUnitSum) * data.factor;
  const totalAmount = data.orderQty * unitPrice;

  // 三项成本合计
  const filmCost = processes.filter(function (p) { return p.name.indexOf('覆') === 0; })
    .reduce(function (s, p) { return s + p.amount; }, 0);
  const outsourceCost = processes.filter(function (p) { return p.isOutsource; })
    .reduce(function (s, p) { return s + p.amount; }, 0);

  rec.result = Object.assign({ expandW: expandW, expandH: expandH }, imp, chain, {
    processes: processes,
    paperPerUnit: paperPerUnit,
    processPerUnitSum: processPerUnitSum,
    unitPrice: unitPrice,
    totalAmount: totalAmount,
    filmCost: filmCost,
    outsourceCost: outsourceCost,
  });
  save();
  renderResult(rec.id);
}

// ---------- 结果 ----------
function renderResult(id) {
  const r = state.records.find(function (x) { return x.id === id; });
  if (!r || !r.result) return;
  const res = r.result;

  const kv = function (label, value) {
    return '<div class="kv"><span class="k">' + label + '</span><span class="v">' + value + '</span></div>';
  };

  // 工序成本行（只显示有金额的）
  const processRows = (res.processes || []).filter(function (p) { return p.amount > 0; })
    .map(function (p) {
      return kv(p.name + (p.isOutsource ? '（委外）' : ''), fmt(p.amount, 2) + ' 元');
    }).join('');

  const html =
    '<div class="sheet">' +
      '<div class="sheet-title">' + escapeHtml(r.name || '未命名产品') + '</div>' +
      '<div class="sheet-craft">' + escapeHtml(r.craft || '') + '</div>' +

      '<h3>一、产品信息</h3>' +
      kv('产品名称', escapeHtml(r.name || '—')) +
      kv('工艺信息', escapeHtml(r.craft || '—')) +
      kv('成品尺寸', fmt(r.productW, 0) + ' × ' + fmt(r.productH, 0) + ' mm') +
      kv('展开尺寸（+2mm 出血）', fmt(res.expandW, 0) + ' × ' + fmt(res.expandH, 0) + ' mm') +
      kv('订单数量', fmt(r.orderQty, 0)) +

      '<h3>二、拼版结果</h3>' +
      kv('纸张规格', res.paperName + '（' + fmt(res.paperW, 0) + ' × ' + fmt(res.paperH, 0) + ' mm）') +
      kv('开数', res.kai + ' 开') +
      kv('开度纸尺寸', fmt(res.sheetW, 0) + ' × ' + fmt(res.sheetH, 0) + ' mm') +
      kv('上机长 × 上机宽', fmt(res.pressW, 0) + ' × ' + fmt(res.pressH, 0) + ' mm') +
      kv('模数（每全开纸印数）', res.moshu) +

      '<h3>三、纸张成本</h3>' +
      kv('P数', r.pCount) +
      kv('印刷贴数', r.tieShu) +
      kv('版式', escapeHtml(r.layout)) +
      kv('正反总色数', r.colorCount) +
      kv('吨价', fmt(r.tonPrice, 2) + ' 元/吨') +
      kv('克重', fmt(r.gram, 0) + ' g/m²') +
      kv('放损数/色令', r.wastePerColor) +
      kv('大张数量（不含损）', fmt(res.bigSheetsNoWaste, 2)) +
      kv('印刷数量（印张）', fmt(res.yinZhang, 2)) +
      kv('放损总数', fmt(res.waste, 2)) +
      kv('大张数量（含损）', fmt(res.bigSheetsWithWaste, 2)) +
      kv('吨位', fmt(res.tonnage, 6) + ' 吨') +
      kv('纸张金额', fmt(res.paperAmount, 2) + ' 元') +
      kv('单张纸价格', fmt(res.perSheetPrice, 4) + ' 元') +
      kv('印张单面面积', fmt(res.yinZhangArea, 4) + ' m²') +
      kv('印张总面积', fmt(res.totalArea, 2) + ' m²') +

      '<h3>四、工序成本</h3>' +
      processRows +

      '<h3>五、汇总</h3>' +
      kv('纸张单本价', fmt(res.paperPerUnit, 4) + ' 元') +
      kv('工序单本价合计', fmt(res.processPerUnitSum, 4) + ' 元') +
      kv('单价（× 系数 ' + fmt(r.factor, 2) + '）', fmt(res.unitPrice, 4) + ' 元') +
      kv('总金额', fmt(res.totalAmount, 2) + ' 元') +
      kv('单位成本', fmt(res.totalAmount > 0 ? res.totalAmount / r.orderQty : 0, 4) + ' 元') +
      kv('膜成本', fmt(res.filmCost, 2) + ' 元') +
      kv('委外成本', fmt(res.outsourceCost, 2) + ' 元') +
      kv('纸张占比', fmt(res.totalAmount > 0 ? res.paperAmount / res.totalAmount * 100 : 0, 1) + ' %') +

      '<div class="sheet-actions">' +
        '<button class="btn btn-primary" id="btn-recalc">返回编辑</button>' +
      '</div>' +
    '</div>';

  document.getElementById('result-content').innerHTML = html;
  document.getElementById('btn-recalc').onclick = function () { renderEdit(id); };
  showView('result');
}

// ---------- 事件绑定 ----------
document.getElementById('btn-add').addEventListener('click', function () {
  const rec = newRecord();
  state.records.push(rec);
  save();
  renderList();
  renderEdit(rec.id);
});

document.getElementById('btn-back').addEventListener('click', function () {
  renderList();
  showView('list');
});
document.getElementById('btn-back2').addEventListener('click', function () {
  renderList();
  showView('list');
});

document.getElementById('record-list').addEventListener('click', function (e) {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.action === 'open') {
    renderEdit(id);
  } else if (btn.dataset.action === 'del') {
    if (confirm('确定删除这条记录？')) {
      state.records = state.records.filter(function (x) { return x.id !== id; });
      save();
      renderList();
    }
  }
});

document.getElementById('btn-calc').addEventListener('click', calcAndShow);

document.getElementById('in-paper').addEventListener('change', function () {
  togglePaperFields(this.value);
});

// 勾选/取消工序时，联动启用/禁用其面数/起步价/数量/单价输入
document.getElementById('process-checkboxes').addEventListener('change', function (e) {
  if (e.target.classList.contains('proc-cb')) {
    const label = e.target.parentElement;
    ['proc-face', 'proc-base', 'proc-qty', 'proc-unit'].forEach(function (cls) {
      const el = label.querySelector('.' + cls);
      if (el) el.disabled = !e.target.checked;
    });
  }
});

// ---------- 启动 ----------
buildProcessCheckboxes();
renderList();
showView('list');
