/* ============================================================
   Louis OS — app.js — v0.1.1
   LocalStorage keys (unchanged):
     los_focus         string
     los_focus_saved   timestamp
     los_cards         JSON array of {id, text, col}
     los_decisions     JSON array of {id, decision, reason, date}
     los_roi_input     number 0–5
     los_roi_output    number 0–5
     los_roi_saved     timestamp
   ============================================================ */

'use strict';

// ── KEYS ─────────────────────────────────────────────────────
const KEYS = {
  FOCUS:       'los_focus',
  FOCUS_SAVED: 'los_focus_saved',
  CARDS:       'los_cards',
  DECISIONS:   'los_decisions',
  ROI_INPUT:   'los_roi_input',
  ROI_OUTPUT:  'los_roi_output',
  ROI_SAVED:   'los_roi_saved',
};

// ── UTILS ────────────────────────────────────────────────────
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function fmtTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
}

function fmtDate(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' });
}

function load(key, fallback = null) {
  try {
    const v = localStorage.getItem(key);
    return v !== null ? JSON.parse(v) : fallback;
  } catch { return fallback; }
}

function store(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

// Auto-save debounce
let _debounceTimers = {};
function debounce(key, fn, ms = 500) {
  clearTimeout(_debounceTimers[key]);
  _debounceTimers[key] = setTimeout(fn, ms);
}

function flashSaving() {
  const el = document.getElementById('autosave-indicator');
  if (!el) return;
  el.textContent = 'Saved';
  el.classList.add('saving');
  clearTimeout(flashSaving._t);
  flashSaving._t = setTimeout(() => {
    el.textContent = '';
    el.classList.remove('saving');
  }, 1500);
}

// ── HEADER DATE ──────────────────────────────────────────────
function initDate() {
  const el = document.getElementById('header-date');
  const now = new Date();
  const opts = { weekday: 'short', month: 'short', day: 'numeric' };
  el.textContent = now.toLocaleDateString('zh-TW', opts);
}

// ── STORAGE STATUS ───────────────────────────────────────────
function updateStorageStatus() {
  const el = document.getElementById('footer-storage');
  if (!el) return;
  const keys = Object.values(KEYS);
  const total = keys.reduce((acc, k) => {
    const v = localStorage.getItem(k);
    return acc + (v ? v.length : 0);
  }, 0);
  el.textContent = `Local: ${(total / 1024).toFixed(1)} KB`;
}

// ── SECTION A: TODAY'S FOCUS ─────────────────────────────────
function initFocus() {
  const input = document.getElementById('focus-input');
  const savedAt = load(KEYS.FOCUS_SAVED, null);
  input.value = load(KEYS.FOCUS, '');
  updateFocusHint(savedAt);

  input.addEventListener('input', () => {
    debounce('focus', () => {
      const ts = Date.now();
      store(KEYS.FOCUS, input.value.trim());
      store(KEYS.FOCUS_SAVED, ts);
      updateFocusHint(ts);
      flashSaving();
      updateStorageStatus();
    });
  });
}

function updateFocusHint(ts) {
  const el = document.getElementById('focus-saved-at');
  if (!el) return;
  el.textContent = ts ? 'auto-saved ' + fmtTime(ts) : '';
}

// ── SECTION B: PROJECT BOARD ─────────────────────────────────
let cards = [];
let draggingId = null;

function initBoard() {
  cards = load(KEYS.CARDS, []);
  renderBoard();

  document.getElementById('new-card-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addCard();
  });
}

function addCard() {
  const input = document.getElementById('new-card-input');
  const colSel = document.getElementById('new-card-col');
  const text = input.value.trim();
  if (!text) return;

  cards.push({ id: uid(), text, col: colSel.value });
  store(KEYS.CARDS, cards);
  renderBoard();
  updateStorageStatus();
  input.value = '';
  input.focus();
}

function deleteCard(id) {
  cards = cards.filter(c => c.id !== id);
  store(KEYS.CARDS, cards);
  renderBoard();
  updateStorageStatus();
}

function renderBoard() {
  ['mission', 'build', 'delegate', 'delete'].forEach(col => {
    const el = document.getElementById('col-' + col);
    el.innerHTML = '';
    cards.filter(c => c.col === col).forEach(card => el.appendChild(makeCardEl(card)));
  });
}

function makeCardEl(card) {
  const div = document.createElement('div');
  div.className = 'kcard';
  div.draggable = true;
  div.dataset.id = card.id;

  const span = document.createElement('span');
  span.className = 'kcard-text';
  span.textContent = card.text;

  const btn = document.createElement('button');
  btn.className = 'kcard-del';
  btn.textContent = '×';
  btn.title = 'Delete';
  btn.addEventListener('click', () => deleteCard(card.id));

  div.appendChild(span);
  div.appendChild(btn);

  div.addEventListener('dragstart', (e) => {
    draggingId = card.id;
    div.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });

  div.addEventListener('dragend', () => {
    div.classList.remove('dragging');
    draggingId = null;
    document.querySelectorAll('.kanban-cards').forEach(c => c.classList.remove('drag-over'));
  });

  return div;
}

function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.kanban-cards').forEach(c => c.classList.remove('drag-over'));
  e.currentTarget.classList.add('drag-over');
}

function onDrop(e, col) {
  e.preventDefault();
  if (!draggingId) return;
  const card = cards.find(c => c.id === draggingId);
  if (card) {
    card.col = col;
    store(KEYS.CARDS, cards);
    renderBoard();
    updateStorageStatus();
  }
  document.querySelectorAll('.kanban-cards').forEach(c => c.classList.remove('drag-over'));
}

// ── SECTION C: DECISION JOURNAL ──────────────────────────────
let decisions = [];

function initDecisions() {
  decisions = load(KEYS.DECISIONS, []);
  renderDecisions();

  document.getElementById('reason-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveDecision();
  });
}

function saveDecision() {
  const d = document.getElementById('decision-input').value.trim();
  const r = document.getElementById('reason-input').value.trim();
  if (!d) return;

  decisions.unshift({ id: uid(), decision: d, reason: r, date: Date.now() });
  store(KEYS.DECISIONS, decisions);
  renderDecisions();
  updateStorageStatus();

  document.getElementById('decision-input').value = '';
  document.getElementById('reason-input').value = '';
  document.getElementById('decision-input').focus();
}

function deleteDecision(id) {
  decisions = decisions.filter(d => d.id !== id);
  store(KEYS.DECISIONS, decisions);
  renderDecisions();
  updateStorageStatus();
}

function renderDecisions() {
  const log = document.getElementById('decision-log');
  log.innerHTML = '';

  decisions.forEach(entry => {
    const div = document.createElement('div');
    div.className = 'dentry';

    const date = document.createElement('span');
    date.className = 'dentry-date';
    date.textContent = fmtDate(entry.date);

    const body = document.createElement('div');
    body.className = 'dentry-body';

    const dec = document.createElement('div');
    dec.className = 'dentry-decision';
    dec.textContent = entry.decision;
    body.appendChild(dec);

    if (entry.reason) {
      const rea = document.createElement('div');
      rea.className = 'dentry-reason';
      rea.textContent = entry.reason;
      body.appendChild(rea);
    }

    const btn = document.createElement('button');
    btn.className = 'dentry-del';
    btn.textContent = '×';
    btn.title = 'Delete';
    btn.addEventListener('click', () => deleteDecision(entry.id));

    div.appendChild(date);
    div.appendChild(body);
    div.appendChild(btn);
    log.appendChild(div);
  });
}

// ── SECTION D: ROI ───────────────────────────────────────────
let roiInput = 0;
let roiOutput = 0;

function initROI() {
  roiInput  = load(KEYS.ROI_INPUT, 0);
  roiOutput = load(KEYS.ROI_OUTPUT, 0);
  const savedAt = load(KEYS.ROI_SAVED, null);

  buildStars('stars-input',  'input',  roiInput);
  buildStars('stars-output', 'output', roiOutput);
  updateROIHint(savedAt);
}

function buildStars(containerId, type, current) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';

  for (let i = 1; i <= 5; i++) {
    const star = document.createElement('span');
    star.className = 'star' + (i <= current ? ' active' : '');
    star.textContent = '★';
    star.addEventListener('click', () => onStarClick(type, i));
    star.addEventListener('mouseover', () => highlightStars(containerId, i));
    star.addEventListener('mouseout', () => {
      highlightStars(containerId, type === 'input' ? roiInput : roiOutput);
    });
    container.appendChild(star);
  }

  const scoreEl = document.getElementById('score-' + type);
  if (scoreEl) {
    scoreEl.innerHTML = current + '<span class="score-denom">/5</span>';
  }
}

function highlightStars(containerId, value) {
  document.querySelectorAll('#' + containerId + ' .star').forEach((s, idx) => {
    s.classList.toggle('active', idx + 1 <= value);
  });
}

function onStarClick(type, value) {
  if (type === 'input') {
    roiInput = value;
    buildStars('stars-input', 'input', roiInput);
  } else {
    roiOutput = value;
    buildStars('stars-output', 'output', roiOutput);
  }
  // Auto-save ROI on click
  const ts = Date.now();
  store(KEYS.ROI_INPUT, roiInput);
  store(KEYS.ROI_OUTPUT, roiOutput);
  store(KEYS.ROI_SAVED, ts);
  updateROIHint(ts);
  flashSaving();
  updateStorageStatus();
}

function updateROIHint(ts) {
  const el = document.getElementById('roi-saved-at');
  if (!el) return;
  el.textContent = ts ? 'auto-saved ' + fmtTime(ts) : '';
}

// ── INIT ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initDate();
  initFocus();
  initBoard();
  initDecisions();
  initROI();
  updateStorageStatus();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }
});
