/* ============================================================
   app.js — นำทาง, เครื่องมือวาด SVG, เรนเดอร์เนื้อหา
   ============================================================ */

/* ---------- SVG helpers ---------- */
const SHAPE_COLORS = {
  terminal: '#22c55e', process: '#3b82f6', io: '#a855f7', decision: '#f59e0b',
  prep: '#14b8a6', connector: '#64748b', document: '#ec4899', subroutine: '#6366f1'
};

function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function tspans(text, x, y) {
  const lines = String(text).split('\n');
  const lh = 16;
  const startY = y - (lines.length - 1) * lh / 2 + 5;
  return lines.map((l, i) => `<tspan x="${x}" y="${startY + i * lh}">${esc(l)}</tspan>`).join('');
}

function node(shape, text, cx, cy, w, h) {
  const col = SHAPE_COLORS[shape] || '#3b82f6';
  const x = cx - w / 2, y = cy - h / 2;
  const s = 14; // skew/inset
  let g = '';
  switch (shape) {
    case 'terminal':
      g = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${col}"/>`; break;
    case 'process':
      g = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${col}"/>`; break;
    case 'io':
      g = `<polygon points="${x + s},${y} ${x + w},${y} ${x + w - s},${y + h} ${x},${y + h}" fill="${col}"/>`; break;
    case 'decision':
      g = `<polygon points="${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}" fill="${col}"/>`; break;
    case 'prep':
      g = `<polygon points="${x + s},${y} ${x + w - s},${y} ${x + w},${cy} ${x + w - s},${y + h} ${x + s},${y + h} ${x},${cy}" fill="${col}"/>`; break;
    case 'connector':
      g = `<circle cx="${cx}" cy="${cy}" r="${h / 2}" fill="${col}"/>`; break;
    case 'document':
      g = `<path d="M${x},${y} H${x + w} V${y + h - 8} Q${cx},${y + h + 8} ${x},${y + h - 8} Z" fill="${col}"/>`; break;
    case 'subroutine':
      g = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${col}"/>` +
          `<line x1="${x + 7}" y1="${y}" x2="${x + 7}" y2="${y + h}" stroke="rgba(255,255,255,.4)" stroke-width="2"/>` +
          `<line x1="${x + w - 7}" y1="${y}" x2="${x + w - 7}" y2="${y + h}" stroke="rgba(255,255,255,.4)" stroke-width="2"/>`; break;
    default:
      g = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${col}"/>`;
  }
  return `${g}<text class="fnode">${tspans(text, cx, cy)}</text>`;
}

function arrow(x1, y1, x2, y2, label) {
  let out = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#64748b" stroke-width="2" marker-end="url(#a)"/>`;
  if (label) out += edgeLabel((x1 + x2) / 2, (y1 + y2) / 2, label);
  return out;
}

function pathArrow(d, label, lx, ly) {
  let out = `<path d="${d}" fill="none" stroke="#64748b" stroke-width="2" marker-end="url(#a)"/>`;
  if (label) out += edgeLabel(lx, ly, label);
  return out;
}

function edgeLabel(x, y, text) {
  const w = String(text).length * 9 + 10;
  return `<rect x="${x - w / 2}" y="${y - 10}" width="${w}" height="20" rx="5" fill="#fff" opacity="0.92"/>` +
         `<text x="${x}" y="${y + 4}" class="flabel" text-anchor="middle">${esc(text)}</text>`;
}

const SVG_DEFS = `<defs><marker id="a" markerWidth="11" markerHeight="11" refX="8" refY="4" orient="auto">
  <path d="M0,0 L8,4 L0,8 Z" fill="#64748b"/></marker></defs>`;

function wrapSvg(inner, w, h) {
  return `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${SVG_DEFS}${inner}</svg>`;
}

/* ---------- Diagram generators (ใช้ใน data.js) ---------- */
function seqDiagram(items) {
  const W = 300, cx = W / 2, H = 46, G = 30, top0 = 18;
  const total = top0 * 2 + items.length * H + (items.length - 1) * G;
  let parts = [], prevBottom = null;
  items.forEach(([shape, text], i) => {
    const top = top0 + i * (H + G), cy = top + H / 2;
    if (prevBottom !== null) parts.push(arrow(cx, prevBottom, cx, top));
    parts.push(node(shape, text, cx, cy, 190, H));
    prevBottom = top + H;
  });
  return wrapSvg(parts.join(''), W, total);
}

function branchDiagram({ start, input, cond, yes, no, end }) {
  const W = 460;
  let p = [];
  p.push(node('terminal', start, 230, 40, 150, 46));
  p.push(arrow(230, 63, 230, 87));
  p.push(node('io', input, 230, 110, 170, 46));
  p.push(arrow(230, 133, 230, 165));
  p.push(node('decision', cond, 230, 212, 150, 92)); // top 166, bottom 258, left 155, right 305
  p.push(node('process', yes, 110, 322, 150, 46));
  p.push(node('process', no, 350, 322, 150, 46));
  p.push(pathArrow('M155,212 H110 V299', 'ใช่', 120, 235));
  p.push(pathArrow('M305,212 H350 V299', 'ไม่ใช่', 352, 235));
  p.push(node('terminal', end, 230, 420, 150, 46));
  p.push(pathArrow('M110,345 V397 H197', null));
  p.push(pathArrow('M350,345 V397 H263', null));
  return wrapSvg(p.join(''), W, 470);
}

function decisionDiagram({ start, pre, cond, yes, noLabel, end }) {
  const W = 470;
  let p = [];
  p.push(node('terminal', start, 200, 40, 150, 46));
  p.push(arrow(200, 63, 200, 90));
  p.push(node('process', pre, 200, 115, 170, 46));
  p.push(arrow(200, 138, 200, 172));
  p.push(node('decision', cond, 200, 222, 150, 96)); // top174 bottom270 left125 right275
  p.push(node('process', yes, 200, 330, 150, 46));   // top307
  p.push(arrow(200, 270, 200, 307, 'ใช่'));
  p.push(node('terminal', end, 200, 420, 170, 46));  // top397
  p.push(arrow(200, 353, 200, 397));
  // no branch: wait node on right, loop back to decision left vertex
  p.push(node('process', noLabel, 390, 222, 120, 46));
  p.push(arrow(275, 222, 330, 222, 'ไม่'));
  p.push(pathArrow('M390,199 V150 H125 V210', 'วนกลับ', 250, 138));
  return wrapSvg(p.join(''), W, 470);
}

function gradeDiagram() {
  const W = 560, rail = 470;
  let p = [];
  p.push(node('terminal', 'เริ่มต้น', 150, 36, 140, 44));
  p.push(arrow(150, 58, 150, 82));
  p.push(node('io', 'รับคะแนน score', 150, 104, 170, 44));
  p.push(arrow(150, 126, 150, 156));
  const conds = [['score ≥ 80 ?', 'เกรด A'], ['score ≥ 70 ?', 'เกรด B'], ['score ≥ 60 ?', 'เกรด C']];
  let y = 200;
  conds.forEach(([c, g], i) => {
    p.push(node('decision', c, 150, y, 150, 84)); // left75 right225 bottom y+42 top y-42
    p.push(node('process', g, 380, y, 120, 44));
    p.push(arrow(225, y, 320, y, 'ใช่'));
    p.push(pathArrow(`M440,${y} H${rail} V560`, null)); // to bottom rail
    if (i < conds.length - 1) p.push(arrow(150, y + 42, 150, y + 58, 'ไม่'));
    y += 100;
  });
  // final else -> F
  p.push(arrow(150, y - 100 + 42, 150, y - 6, 'ไม่'));
  p.push(node('process', 'เกรด F', 150, y + 18, 120, 44)); // cy=y+18
  p.push(pathArrow(`M210,${y + 18} H${rail} V560`, null));
  // end terminal at bottom center-right
  p.push(node('terminal', 'แสดงเกรด · สิ้นสุด', 320, 570, 200, 44));
  p.push(pathArrow(`M${rail},560 H420`, null));
  return wrapSvg(p.join(''), W, 610);
}

function loopDiagram() {
  const W = 470;
  let p = [];
  p.push(node('terminal', 'เริ่มต้น', 170, 40, 140, 44));
  p.push(arrow(170, 62, 170, 88));
  p.push(node('prep', 'กำหนด i = 1', 170, 112, 160, 46));
  p.push(arrow(170, 135, 170, 168));
  p.push(node('decision', 'i ≤ 5 ?', 170, 218, 140, 92)); // left100 right240 bottom264 top172
  p.push(node('io', 'แสดงค่า i', 170, 322, 150, 46)); // top299
  p.push(arrow(170, 264, 170, 299, 'ใช่'));
  p.push(node('process', 'i = i + 1', 170, 410, 150, 46)); // top387
  p.push(arrow(170, 345, 170, 387));
  // loop back: from i=i+1 left, up left rail, into decision left vertex
  p.push(pathArrow('M95,410 H45 V218 H100', 'วนซ้ำ', 45, 175));
  // no branch -> end on right
  p.push(node('terminal', 'สิ้นสุด', 380, 218, 130, 44));
  p.push(arrow(240, 218, 315, 218, 'ไม่'));
  return wrapSvg(p.join(''), W, 470);
}

/* ---------- symbol mini visual ---------- */
function symbolSVG(shape, arrowOnly) {
  if (arrowOnly) {
    return `<svg viewBox="0 0 150 90" xmlns="http://www.w3.org/2000/svg">${SVG_DEFS}
      <line x1="30" y1="45" x2="118" y2="45" stroke="#3b82f6" stroke-width="4" marker-end="url(#a)"/></svg>`;
  }
  const cx = 75, cy = 45;
  let inner;
  if (shape === 'connector') inner = node('connector', 'A', cx, cy, 56, 56);
  else if (shape === 'decision') inner = node('decision', 'เงื่อนไข', cx, cy, 130, 74);
  else inner = node(shape, '', cx, cy, 120, 50);
  return `<svg viewBox="0 0 150 90" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
}

/* ============================================================
   RENDER
   ============================================================ */
function renderSymbols() {
  const grid = document.getElementById('symbolGrid');
  grid.innerHTML = SYMBOLS.map(s => `
    <div class="symbol-card">
      <div class="sym-visual">${symbolSVG(s.shape, s.arrow)}</div>
      <h3>${esc(s.name)} <span class="sym-en">${esc(s.en)}</span></h3>
      <p>${esc(s.desc)}</p>
      <div class="sym-use">📌 ${esc(s.use)}</div>
    </div>`).join('');
}

let currentExample = 0;
function renderExamples() {
  const tabs = document.getElementById('exampleTabs');
  tabs.innerHTML = EXAMPLES.map((e, i) =>
    `<button class="ex-tab ${i === 0 ? 'active' : ''}" data-ex="${i}">${e.icon} ${esc(e.title)}</button>`).join('');
  tabs.querySelectorAll('.ex-tab').forEach(t => t.addEventListener('click', () => {
    currentExample = +t.dataset.ex;
    tabs.querySelectorAll('.ex-tab').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    showExample();
  }));
  showExample();
}
function showExample() {
  const e = EXAMPLES[currentExample];
  const view = document.getElementById('exampleView');
  view.innerHTML = `
    <div class="ex-info">
      <span class="ex-cat">${esc(e.cat)}</span>
      <h3>${e.icon} ${esc(e.title)}</h3>
      <p>${esc(e.desc)}</p>
      <ol class="ex-steps">${e.steps.map((s, i) => `<li data-n="${i + 1}">${esc(s)}</li>`).join('')}</ol>
    </div>
    <div class="ex-diagram">${e.diagram()}</div>`;
}

/* ---------- Quiz ---------- */
function renderQuiz() {
  const wrap = document.getElementById('quizWrap');
  let score = 0, answered = 0;
  wrap.innerHTML = QUIZ.map((q, i) => `
    <div class="quiz-card" data-qi="${i}">
      <div class="quiz-q"><span class="quiz-qnum">ข้อ ${i + 1}.</span> ${esc(q.q)}</div>
      ${q.visual ? `<div class="quiz-visual"><svg viewBox="0 0 150 90" width="150" xmlns="http://www.w3.org/2000/svg">${node(q.visual.shape, q.visual.text, 75, 45, q.visual.shape === 'decision' ? 130 : 120, q.visual.shape === 'decision' ? 74 : 50)}</svg></div>` : ''}
      <div class="quiz-opts">
        ${q.opts.map((o, j) => `<button class="quiz-opt" data-qi="${i}" data-oi="${j}">${esc(o)}</button>`).join('')}
      </div>
      <div class="quiz-feedback" id="fb-${i}"></div>
    </div>`).join('') + `<div class="quiz-score" id="quizScore" style="display:none"></div>`;

  wrap.querySelectorAll('.quiz-opt').forEach(btn => btn.addEventListener('click', () => {
    const qi = +btn.dataset.qi, oi = +btn.dataset.oi, q = QUIZ[qi];
    const card = wrap.querySelector(`.quiz-card[data-qi="${qi}"]`);
    if (card.dataset.done) return;
    card.dataset.done = '1';
    answered++;
    const opts = card.querySelectorAll('.quiz-opt');
    opts.forEach(o => o.disabled = true);
    opts[q.answer].classList.add('correct');
    const fb = card.querySelector('.quiz-feedback');
    if (oi === q.answer) {
      score++;
      fb.className = 'quiz-feedback show ok'; fb.textContent = '✅ ถูกต้อง! ' + q.why;
    } else {
      btn.classList.add('wrong');
      fb.className = 'quiz-feedback show no'; fb.textContent = '💡 ' + q.why;
    }
    if (answered === QUIZ.length) {
      const sc = document.getElementById('quizScore');
      sc.style.display = 'block';
      sc.innerHTML = `🎉 คุณทำได้ ${score} / ${QUIZ.length} คะแนน<br>
        <button class="btn btn-ghost" onclick="renderQuiz()" style="background:#fff">ทำแบบทดสอบใหม่</button>`;
      sc.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }));
}

/* ============================================================
   NAVIGATION
   ============================================================ */
function navTo(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === id));
  document.querySelectorAll('.main-nav a').forEach(a => a.classList.toggle('active', a.dataset.nav === id));
  document.getElementById('mainNav').classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (history.replaceState) history.replaceState(null, '', '#' + id);
}

function initNav() {
  document.querySelectorAll('[data-nav]').forEach(el => {
    el.addEventListener('click', e => { e.preventDefault(); navTo(el.dataset.nav); });
  });
  document.getElementById('navToggle').addEventListener('click', () => {
    document.getElementById('mainNav').classList.toggle('open');
  });
  const hash = location.hash.replace('#', '');
  if (hash && document.getElementById(hash)) navTo(hash);
}

/* ---------- init ---------- */
document.addEventListener('DOMContentLoaded', () => {
  renderSymbols();
  renderExamples();
  renderQuiz();
  initNav();
  if (typeof initBuilder === 'function') initBuilder();
});
