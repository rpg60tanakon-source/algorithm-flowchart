/* ============================================================
   builder.js — เครื่องมือลากสร้าง Flowchart
   ============================================================ */

const PALETTE = [
  { type: 'terminal',   label: 'เริ่ม / จบ',   text: 'เริ่มต้น' },
  { type: 'process',    label: 'ประมวลผล',    text: 'ประมวลผล' },
  { type: 'io',         label: 'รับ/แสดงผล',  text: 'รับข้อมูล' },
  { type: 'decision',   label: 'ตัดสินใจ',    text: 'เงื่อนไข?' },
  { type: 'prep',       label: 'เตรียมการ',   text: 'i = 1' },
  { type: 'connector',  label: 'จุดเชื่อม',   text: 'A' },
  { type: 'document',   label: 'เอกสาร',      text: 'พิมพ์ผล' },
  { type: 'subroutine', label: 'โปรแกรมย่อย', text: 'ฟังก์ชัน()' },
];

const B = {
  nodes: new Map(),        // id -> {id, el, type, text}
  edges: [],               // {id, from, to, label}
  seq: 1,
  connectMode: false,
  connectSrc: null,        // id
  selected: null,          // {kind:'node'|'edge', id}
  dragNode: null,          // {id, dx, dy}
  dragNew: null,           // {type, text, ghost}
  editTarget: null,        // {kind, id}
  popupEdge: null,         // edge id ที่กำลังใส่ป้าย
};

let CANVAS, EDGES, EMPTY, STATUS, POPUP;

function initBuilder() {
  CANVAS = document.getElementById('canvas');
  EDGES = document.getElementById('edges');
  EMPTY = document.getElementById('canvasEmpty');
  STATUS = document.getElementById('toolStatus');

  buildPalette();
  buildEdgePopup();

  document.getElementById('btnConnect').addEventListener('click', toggleConnect);
  document.getElementById('btnDelete').addEventListener('click', deleteSelected);
  document.getElementById('btnClear').addEventListener('click', clearAll);
  document.getElementById('btnSave').addEventListener('click', saveFlow);
  document.getElementById('btnLoad').addEventListener('click', loadFlow);
  document.getElementById('btnExport').addEventListener('click', exportPNG);

  CANVAS.addEventListener('pointerdown', e => {
    if (e.target === CANVAS || e.target === EMPTY || e.target === EDGES) { select(null); closeEdgePopup(); }
  });

  // ปิด popup เมื่อคลิกที่อื่น
  document.addEventListener('pointerdown', e => {
    if (B.popupEdge && !POPUP.contains(e.target) && !e.target.classList.contains('edge-chip')) closeEdgePopup();
  });

  // edit modal
  document.getElementById('editOk').addEventListener('click', applyEdit);
  document.getElementById('editCancel').addEventListener('click', closeEdit);
  document.getElementById('editText').addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) applyEdit();
  });

  // global pointer handlers for dragging
  document.addEventListener('pointermove', onPointerMove);
  document.addEventListener('pointerup', onPointerUp);

  window.addEventListener('keydown', e => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && B.selected &&
        document.getElementById('builder').classList.contains('active') &&
        document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault(); deleteSelected();
    }
  });

  window.addEventListener('resize', redrawEdges);
}

/* ---------- Palette ---------- */
function paletteMini(type) {
  const inner = node(type, '', 60, 30, type === 'connector' ? 44 : 104, 44);
  return `<svg viewBox="0 0 120 60" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
}
function buildPalette() {
  const box = document.getElementById('paletteItems');
  box.innerHTML = PALETTE.map(p =>
    `<div class="palette-item" data-type="${p.type}" data-text="${esc(p.text)}">
       <div class="pi-shape">${paletteMini(p.type)}</div>
       <span class="pi-label">${esc(p.label)}</span>
     </div>`).join('');
  box.querySelectorAll('.palette-item').forEach(item => {
    item.addEventListener('pointerdown', e => startNewDrag(e, item));
  });
}

/* ---------- Drag from palette to create ---------- */
function startNewDrag(e, item) {
  e.preventDefault();
  const type = item.dataset.type, text = item.dataset.text;
  const ghost = document.createElement('div');
  ghost.className = 'drag-ghost';
  ghost.style.width = '120px';
  ghost.innerHTML = paletteMini(type);
  document.body.appendChild(ghost);
  moveGhost(ghost, e.clientX, e.clientY);
  B.dragNew = { type, text, ghost };
}
function moveGhost(ghost, x, y) { ghost.style.left = x + 'px'; ghost.style.top = y + 'px'; }

/* ---------- Global pointer move/up ---------- */
function onPointerMove(e) {
  if (B.dragNew) {
    moveGhost(B.dragNew.ghost, e.clientX, e.clientY);
    const r = CANVAS.getBoundingClientRect();
    CANVAS.parentElement.classList.toggle('drag-over',
      e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
  } else if (B.dragNode) {
    const r = CANVAS.getBoundingClientRect();
    const el = B.nodes.get(B.dragNode.id).el;
    let left = e.clientX - r.left - B.dragNode.dx;
    let top = e.clientY - r.top - B.dragNode.dy;
    left = Math.max(0, Math.min(left, CANVAS.clientWidth - el.offsetWidth));
    top = Math.max(0, Math.min(top, CANVAS.clientHeight - el.offsetHeight));
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    redrawEdges();
  }
}
function onPointerUp(e) {
  if (B.dragNew) {
    const r = CANVAS.getBoundingClientRect();
    CANVAS.parentElement.classList.remove('drag-over');
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
      const x = e.clientX - r.left, y = e.clientY - r.top;
      createNode(B.dragNew.type, B.dragNew.text, x, y, true);
    }
    B.dragNew.ghost.remove();
    B.dragNew = null;
  }
  if (B.dragNode) B.dragNode = null;
}

/* ---------- Node creation ---------- */
function createNode(type, text, x, y, center) {
  const id = 'n' + (B.seq++);
  const el = document.createElement('div');
  el.className = 'node node-' + type;
  el.dataset.id = id;
  el.innerHTML = `<span>${esc(text)}</span>`;
  CANVAS.appendChild(el);
  if (center) { x -= el.offsetWidth / 2; y -= el.offsetHeight / 2; }
  x = Math.max(0, Math.min(x, CANVAS.clientWidth - el.offsetWidth));
  y = Math.max(0, Math.min(y, CANVAS.clientHeight - el.offsetHeight));
  el.style.left = x + 'px';
  el.style.top = y + 'px';

  el.addEventListener('pointerdown', e => onNodeDown(e, id));
  el.addEventListener('dblclick', e => { e.preventDefault(); openEdit('node', id); });

  B.nodes.set(id, { id, el, type, text });
  updateEmpty();
  return id;
}

function onNodeDown(e, id) {
  e.stopPropagation();
  if (B.dragNew) return;
  if (B.connectMode) { handleConnect(id); return; }
  select({ kind: 'node', id });
  const el = B.nodes.get(id).el;
  const r = CANVAS.getBoundingClientRect();
  B.dragNode = { id, dx: e.clientX - r.left - el.offsetLeft, dy: e.clientY - r.top - el.offsetTop };
  e.preventDefault();
}

/* ---------- Connect mode ---------- */
function toggleConnect() {
  B.connectMode = !B.connectMode;
  B.connectSrc = null;
  clearConnectHighlight();
  document.getElementById('btnConnect').classList.toggle('active', B.connectMode);
  CANVAS.style.cursor = B.connectMode ? 'crosshair' : '';
  setStatus(B.connectMode ? 'โหมดเชื่อมลูกศร: คลิกกล่องต้นทาง แล้วคลิกกล่องปลายทาง' : '');
}
function handleConnect(id) {
  if (!B.connectSrc) {
    B.connectSrc = id;
    B.nodes.get(id).el.classList.add('connect-src');
    setStatus('เลือกต้นทางแล้ว → คลิกกล่องปลายทาง');
  } else if (B.connectSrc === id) {
    clearConnectHighlight(); B.connectSrc = null;
    setStatus('ยกเลิกต้นทาง เลือกใหม่');
  } else {
    addEdge(B.connectSrc, id);
    clearConnectHighlight(); B.connectSrc = null;
    setStatus('เชื่อมแล้ว! คลิกกล่องต้นทางถัดไป หรือปิดโหมดเชื่อม');
  }
}
function clearConnectHighlight() {
  B.nodes.forEach(n => n.el.classList.remove('connect-src'));
}
function addEdge(from, to) {
  if (B.edges.some(e => e.from === from && e.to === to)) return;
  const id = 'e' + (B.seq++);
  B.edges.push({ id, from, to, label: '' });
  redrawEdges();
  // ถ้าเส้นออกจากกล่องตัดสินใจ → เด้งให้ใส่ป้าย ใช่/ไม่ใช่ ทันที
  const src = B.nodes.get(from);
  if (src && src.type === 'decision') {
    const chip = CANVAS.querySelector(`.edge-chip[data-id="${id}"]`);
    if (chip) { const r = chip.getBoundingClientRect(); openEdgePopup(id, r.left + r.width / 2, r.bottom); }
  }
}

/* ---------- Edges drawing ---------- */
function nodeRect(id) {
  const el = B.nodes.get(id).el;
  return { cx: el.offsetLeft + el.offsetWidth / 2, cy: el.offsetTop + el.offsetHeight / 2, w: el.offsetWidth, h: el.offsetHeight };
}
function borderPt(r, tx, ty) {
  const dx = tx - r.cx, dy = ty - r.cy;
  if (dx === 0 && dy === 0) return { x: r.cx, y: r.cy };
  const scale = 1 / Math.max(Math.abs(dx) / (r.w / 2), Math.abs(dy) / (r.h / 2));
  return { x: r.cx + dx * scale, y: r.cy + dy * scale };
}
function redrawEdges() {
  // clear ทั้งเส้นและป้าย (เก็บ <defs> ไว้)
  [...EDGES.querySelectorAll('.edge-line, .edge-hit')].forEach(n => n.remove());
  [...CANVAS.querySelectorAll('.edge-chip')].forEach(n => n.remove());
  B.edges.forEach(edge => {
    const a = B.nodes.get(edge.from), b = B.nodes.get(edge.to);
    if (!a || !b) return;
    const ra = nodeRect(edge.from), rb = nodeRect(edge.to);
    const p1 = borderPt(ra, rb.cx, rb.cy), p2 = borderPt(rb, ra.cx, ra.cy);
    const selected = B.selected && B.selected.kind === 'edge' && B.selected.id === edge.id;
    const line = svgEl('path', { d: `M${p1.x},${p1.y} L${p2.x},${p2.y}`, class: 'edge-line',
      stroke: selected ? '#1e293b' : '#475569', 'stroke-width': selected ? 3 : 2, fill: 'none', 'marker-end': 'url(#arrow)' });
    const hit = svgEl('path', { d: `M${p1.x},${p1.y} L${p2.x},${p2.y}`, class: 'edge-hit',
      stroke: 'transparent', 'stroke-width': 16, fill: 'none' });
    hit.style.pointerEvents = 'stroke'; hit.style.cursor = 'pointer';
    hit.addEventListener('pointerdown', ev => { ev.stopPropagation(); select({ kind: 'edge', id: edge.id }); });
    EDGES.appendChild(line); EDGES.appendChild(hit);

    // ป้ายกำกับ (คลิกได้) ตรงกลางเส้น
    const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
    const chip = document.createElement('div');
    chip.className = 'edge-chip ' + (edge.label ? 'has-label' : 'empty');
    chip.dataset.id = edge.id;
    chip.textContent = edge.label || '＋';
    chip.title = edge.label ? 'คลิกเพื่อแก้ป้าย' : 'คลิกเพื่อใส่ป้าย ใช่/ไม่ใช่';
    chip.style.left = mx + 'px';
    chip.style.top = my + 'px';
    chip.addEventListener('pointerdown', ev => ev.stopPropagation());
    chip.addEventListener('click', ev => {
      ev.stopPropagation();
      select({ kind: 'edge', id: edge.id });
      openEdgePopup(edge.id, ev.clientX, ev.clientY);
    });
    CANVAS.appendChild(chip);
  });
}

/* ---------- Edge label popup ---------- */
function buildEdgePopup() {
  POPUP = document.createElement('div');
  POPUP.className = 'edge-label-popup';
  POPUP.hidden = true;
  POPUP.innerHTML = `
    <div class="elp-title">ป้ายกำกับบนเส้น</div>
    <div class="elp-quick">
      <button data-v="ใช่">ใช่</button>
      <button data-v="ไม่ใช่">ไม่ใช่</button>
      <button data-v="จริง">จริง</button>
      <button data-v="เท็จ">เท็จ</button>
    </div>
    <div class="elp-row">
      <input type="text" class="elp-input" placeholder="พิมพ์ข้อความเอง..." />
      <button class="elp-ok">ตกลง</button>
    </div>
    <div class="elp-row">
      <button class="elp-clear">ล้างป้าย</button>
      <button class="elp-del">ลบเส้นนี้</button>
    </div>`;
  document.body.appendChild(POPUP);
  POPUP.querySelectorAll('.elp-quick button').forEach(b =>
    b.addEventListener('click', () => setEdgeLabel(b.dataset.v)));
  const input = POPUP.querySelector('.elp-input');
  POPUP.querySelector('.elp-ok').addEventListener('click', () => setEdgeLabel(input.value.trim()));
  input.addEventListener('keydown', e => { if (e.key === 'Enter') setEdgeLabel(input.value.trim()); });
  POPUP.querySelector('.elp-clear').addEventListener('click', () => setEdgeLabel(''));
  POPUP.querySelector('.elp-del').addEventListener('click', () => {
    B.edges = B.edges.filter(e => e.id !== B.popupEdge);
    closeEdgePopup(); B.selected = null; redrawEdges();
  });
  POPUP.addEventListener('pointerdown', e => e.stopPropagation());
}
function openEdgePopup(edgeId, x, y) {
  B.popupEdge = edgeId;
  const edge = B.edges.find(e => e.id === edgeId);
  const input = POPUP.querySelector('.elp-input');
  input.value = edge ? edge.label : '';
  POPUP.hidden = false;
  // จัดตำแหน่งไม่ให้ล้นจอ
  const pw = 230, ph = POPUP.offsetHeight || 150;
  let left = x - pw / 2, top = y + 12;
  left = Math.max(8, Math.min(left, window.innerWidth - pw - 8));
  if (top + ph > window.innerHeight - 8) top = y - ph - 12;
  POPUP.style.left = left + 'px';
  POPUP.style.top = Math.max(8, top) + 'px';
  input.focus();
}
function closeEdgePopup() { POPUP.hidden = true; B.popupEdge = null; }
function setEdgeLabel(val) {
  const edge = B.edges.find(e => e.id === B.popupEdge);
  if (edge) edge.label = val;
  closeEdgePopup();
  redrawEdges();
}
function svgEl(tag, attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  return el;
}

/* ---------- Selection ---------- */
function select(sel) {
  B.selected = sel;
  B.nodes.forEach(n => n.el.classList.remove('selected'));
  if (sel && sel.kind === 'node') B.nodes.get(sel.id).el.classList.add('selected');
  redrawEdges();
}
function deleteSelected() {
  if (!B.selected) { setStatus('ยังไม่ได้เลือกสิ่งที่จะลบ (คลิกกล่องหรือเส้นก่อน)'); return; }
  if (B.selected.kind === 'node') {
    const id = B.selected.id;
    B.nodes.get(id).el.remove();
    B.nodes.delete(id);
    B.edges = B.edges.filter(e => e.from !== id && e.to !== id);
  } else {
    B.edges = B.edges.filter(e => e.id !== B.selected.id);
  }
  B.selected = null;
  redrawEdges(); updateEmpty();
}
function clearAll() {
  if (B.nodes.size && !confirm('ล้าง Flowchart ทั้งหมด?')) return;
  B.nodes.forEach(n => n.el.remove());
  B.nodes.clear(); B.edges = []; B.selected = null;
  redrawEdges(); updateEmpty();
}

/* ---------- Edit text (node or edge label) ---------- */
function openEdit(kind, id) {
  B.editTarget = { kind, id };
  const ta = document.getElementById('editText');
  document.querySelector('#editModal label').textContent =
    kind === 'node' ? 'ข้อความในสัญลักษณ์' : 'ป้ายกำกับเส้น (เช่น ใช่ / ไม่ใช่)';
  ta.value = kind === 'node' ? B.nodes.get(id).text : (B.edges.find(e => e.id === id)?.label || '');
  document.getElementById('editModal').hidden = false;
  ta.focus(); ta.select();
}
function applyEdit() {
  if (!B.editTarget) return;
  const val = document.getElementById('editText').value;
  if (B.editTarget.kind === 'node') {
    const n = B.nodes.get(B.editTarget.id);
    if (n) { n.text = val; n.el.querySelector('span').textContent = val; }
    redrawEdges();
  } else {
    const e = B.edges.find(x => x.id === B.editTarget.id);
    if (e) e.label = val;
    redrawEdges();
  }
  closeEdit();
}
function closeEdit() { document.getElementById('editModal').hidden = true; B.editTarget = null; }

/* ---------- Save / Load ---------- */
function saveFlow() {
  const data = {
    nodes: [...B.nodes.values()].map(n => ({ id: n.id, type: n.type, text: n.text, x: n.el.offsetLeft, y: n.el.offsetTop })),
    edges: B.edges, seq: B.seq
  };
  localStorage.setItem('flowchart-save', JSON.stringify(data));
  setStatus('💾 บันทึกแล้ว (เก็บในเบราว์เซอร์นี้)');
}
function loadFlow() {
  const raw = localStorage.getItem('flowchart-save');
  if (!raw) { setStatus('ยังไม่มีข้อมูลที่บันทึกไว้'); return; }
  clearAll();
  const data = JSON.parse(raw);
  const idMap = {};
  data.nodes.forEach(n => {
    const newId = createNode(n.type, n.text, n.x, n.y, false);
    idMap[n.id] = newId;
  });
  (data.edges || []).forEach(e => {
    if (idMap[e.from] && idMap[e.to]) B.edges.push({ id: 'e' + (B.seq++), from: idMap[e.from], to: idMap[e.to], label: e.label || '' });
  });
  redrawEdges(); updateEmpty();
  setStatus('📂 เปิดข้อมูลที่บันทึกไว้แล้ว');
}

/* ---------- Export PNG (rebuild as SVG) ---------- */
function exportPNG() {
  if (!B.nodes.size) { setStatus('ยังไม่มีอะไรให้บันทึกเป็นรูป'); return; }
  const pad = 30;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  B.nodes.forEach(n => {
    const el = n.el;
    minX = Math.min(minX, el.offsetLeft); minY = Math.min(minY, el.offsetTop);
    maxX = Math.max(maxX, el.offsetLeft + el.offsetWidth); maxY = Math.max(maxY, el.offsetTop + el.offsetHeight);
  });
  const W = maxX - minX + pad * 2, H = maxY - minY + pad * 2;
  const off = (x, y) => ({ x: x - minX + pad, y: y - minY + pad });

  let inner = '';
  // edges first
  B.edges.forEach(edge => {
    const ra = nodeRect(edge.from), rb = nodeRect(edge.to);
    if (!B.nodes.get(edge.from) || !B.nodes.get(edge.to)) return;
    const p1 = borderPt(ra, rb.cx, rb.cy), p2 = borderPt(rb, ra.cx, ra.cy);
    const a = off(p1.x, p1.y), b = off(p2.x, p2.y);
    inner += arrow(a.x, a.y, b.x, b.y, edge.label || null);
  });
  // nodes
  B.nodes.forEach(n => {
    const el = n.el;
    const c = off(el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight / 2);
    inner += node(n.type, n.text, c.x, c.y, el.offsetWidth, el.offsetHeight);
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <style>.fnode{font-family:'Kanit','Sarabun',sans-serif;font-size:14px;font-weight:600;fill:#fff;text-anchor:middle}
    .flabel{font-family:'Sarabun',sans-serif;font-size:13px;font-weight:600}</style>
    ${SVG_DEFS}<rect width="${W}" height="${H}" fill="#ffffff"/>${inner}</svg>`;

  const scale = 2;
  const img = new Image();
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  img.onload = () => {
    const cv = document.createElement('canvas');
    cv.width = W * scale; cv.height = H * scale;
    const ctx = cv.getContext('2d');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    cv.toBlob(png => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(png);
      a.download = 'flowchart.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    setStatus('🖼️ ดาวน์โหลดรูปแล้ว');
  };
  img.onerror = () => setStatus('เกิดข้อผิดพลาดในการสร้างรูป');
  img.src = url;
}

/* ---------- misc ---------- */
function updateEmpty() { EMPTY.style.display = B.nodes.size ? 'none' : 'grid'; }
function setStatus(msg) { STATUS.textContent = msg; }
