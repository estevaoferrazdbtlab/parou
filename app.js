'use strict';

const CATEGORIES = [
  { name: 'Nome',   icon: '👤' },
  { name: 'Animal', icon: '🐾' },
  { name: 'Cidade', icon: '🌆' },
  { name: 'Fruta',  icon: '🍎' },
  { name: 'Famoso', icon: '⭐' },
  { name: 'Comida', icon: '🍽️' },
];

// Excludes rare letters (K, W, X, Y, Q) for playability
const VALID_LETTERS = 'ABCDEFGHIJLMNOPRSTUVZ'.split('');

const TIMER_DURATION = 120;
const PTS_UNIQUE   = 10;
const PTS_REPEATED = 5;
const MAX_SCORE    = CATEGORIES.length * PTS_UNIQUE;

let timerInterval = null;
let timeLeft = TIMER_DURATION;

// ─── Date helpers ────────────────────────────────────────────────

function getTodayKey() {
  const d = new Date();
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function getDailyLetter() {
  const d = new Date();
  const start = new Date(d.getFullYear(), 0, 1);
  const dayOfYear = Math.floor((d - start) / 86_400_000);
  return VALID_LETTERS[dayOfYear % VALID_LETTERS.length];
}

function getTimeUntilMidnight() {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return midnight - now;
}

function formatCountdown(ms) {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${pad(m)}m`;
  return `${m}m ${pad(s)}s`;
}

function formatTime(secs) {
  return `${Math.floor(secs / 60)}:${pad(secs % 60)}`;
}

// ─── Storage ─────────────────────────────────────────────────────

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

function loadTodayResult() {
  return loadJSON(`parou_result_${getTodayKey()}`, null);
}

function saveTodayResult(result) {
  saveJSON(`parou_result_${getTodayKey()}`, result);
}

// Persists all answers ever given, per category, lowercased.
// Used to detect "repeated" answers across days.
function loadUsedAnswers() {
  return loadJSON('parou_used_answers', {});
}

function persistAnswers(scoredItems) {
  const used = loadUsedAnswers();
  scoredItems.forEach(item => {
    if (!item.text) return;
    if (!used[item.category]) used[item.category] = [];
    const norm = item.text.trim().toLowerCase();
    if (!used[item.category].includes(norm)) used[item.category].push(norm);
  });
  saveJSON('parou_used_answers', used);
}

// ─── Screen routing ──────────────────────────────────────────────

function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(id);
  target.classList.add('active');
  target.scrollTop = 0;
}

// ─── Home ────────────────────────────────────────────────────────

function initHome() {
  const letter = getDailyLetter();
  document.getElementById('home-letter').textContent = letter;

  const todayResult = loadTodayResult();

  const btnPlay      = document.getElementById('btn-play');
  const btnShareHome = document.getElementById('btn-share-home');
  const alreadyDiv   = document.getElementById('already-played');

  // Clean up listeners by cloning
  const newBtnPlay = btnPlay.cloneNode(true);
  btnPlay.parentNode.replaceChild(newBtnPlay, btnPlay);
  const newBtnShareHome = btnShareHome.cloneNode(true);
  btnShareHome.parentNode.replaceChild(newBtnShareHome, btnShareHome);

  if (todayResult) {
    alreadyDiv.classList.remove('hidden');
    document.getElementById('prev-score').textContent = todayResult.total;
    document.getElementById('prev-max').textContent = `/${MAX_SCORE}`;
    newBtnPlay.textContent = 'VER RESULTADO';
    newBtnPlay.addEventListener('click', () => renderResult(todayResult));
    newBtnShareHome.classList.remove('hidden');
    newBtnShareHome.addEventListener('click', () => shareWhatsApp(todayResult));
  } else {
    alreadyDiv.classList.add('hidden');
    newBtnPlay.textContent = 'JOGAR';
    newBtnPlay.addEventListener('click', startGame);
    newBtnShareHome.classList.add('hidden');
  }

  // Live countdown to midnight
  function tickCountdown() {
    document.getElementById('next-letter-countdown').textContent =
      formatCountdown(getTimeUntilMidnight());
  }
  tickCountdown();
  setInterval(tickCountdown, 1000);

  showScreen('screen-home');
}

// ─── Game ────────────────────────────────────────────────────────

function startGame() {
  const letter = getDailyLetter();
  document.getElementById('game-letter').textContent = letter;

  buildInputs(letter);

  timeLeft = TIMER_DURATION;
  renderTimer();

  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    timeLeft--;
    renderTimer();
    if (timeLeft <= 0) {
      clearInterval(timerInterval);
      finishGame();
    }
  }, 1000);

  const btn = document.getElementById('btn-parou');
  const newBtn = btn.cloneNode(true);
  btn.parentNode.replaceChild(newBtn, btn);
  newBtn.addEventListener('click', () => {
    clearInterval(timerInterval);
    finishGame();
  });

  showScreen('screen-game');

  setTimeout(() => {
    const first = document.querySelector('#inputs-list .input-field');
    if (first) first.focus();
  }, 150);
}

function buildInputs(letter) {
  const list = document.getElementById('inputs-list');
  list.innerHTML = '';

  CATEGORIES.forEach(cat => {
    const row = document.createElement('div');
    row.className = 'input-row';
    row.innerHTML = `
      <div class="input-label">
        <span class="cat-icon">${cat.icon}</span>
        <span class="cat-name">${cat.name}</span>
      </div>
      <input
        class="input-field"
        type="text"
        inputmode="text"
        data-category="${cat.name}"
        placeholder="${letter.toLowerCase()}..."
        autocomplete="off"
        autocorrect="off"
        autocapitalize="words"
        spellcheck="false"
      />
    `;

    const input = row.querySelector('.input-field');
    input.addEventListener('input', () => {
      const val = input.value.trim();
      const valid = val.length > 0 && val[0].toUpperCase() === letter;
      row.classList.toggle('valid', valid);
    });

    // Advance to next input on Enter
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const fields = [...document.querySelectorAll('#inputs-list .input-field')];
        const idx = fields.indexOf(input);
        if (idx < fields.length - 1) {
          fields[idx + 1].focus();
        } else {
          input.blur();
        }
      }
    });

    list.appendChild(row);
  });
}

function renderTimer() {
  const circle = document.getElementById('timer-circle');
  const text   = document.getElementById('timer-text');
  const circumference = 2 * Math.PI * 18; // ≈ 113.1

  const progress = timeLeft / TIMER_DURATION;
  circle.style.strokeDashoffset = circumference * (1 - progress);
  text.textContent = formatTime(timeLeft);

  circle.classList.remove('warning', 'danger');
  if (timeLeft <= 30) {
    circle.classList.add('danger');
  } else if (timeLeft <= 60) {
    circle.classList.add('warning');
  }
}

function collectAnswers() {
  const out = {};
  document.querySelectorAll('#inputs-list .input-field').forEach(input => {
    out[input.dataset.category] = input.value.trim();
  });
  return out;
}

// ─── Scoring ─────────────────────────────────────────────────────

function scoreAnswers(answers) {
  const letter = getDailyLetter();
  const used   = loadUsedAnswers();
  const scored = [];
  let total = 0;

  CATEGORIES.forEach(cat => {
    const raw  = answers[cat.name] || '';
    const text = raw.trim();
    const norm = text.toLowerCase();
    const startsOk = norm.length > 0 && norm[0] === letter.toLowerCase();

    if (!text || !startsOk) {
      scored.push({ category: cat.name, icon: cat.icon, text: '', points: 0, type: 'empty' });
      return;
    }

    const prevList  = used[cat.name] || [];
    const isRepeated = prevList.includes(norm);
    const pts = isRepeated ? PTS_REPEATED : PTS_UNIQUE;

    scored.push({ category: cat.name, icon: cat.icon, text, points: pts, type: isRepeated ? 'repeated' : 'unique' });
    total += pts;
  });

  return { scored, total, letter, date: getTodayKey() };
}

function finishGame() {
  const answers = collectAnswers();
  const result  = scoreAnswers(answers);

  persistAnswers(result.scored);
  saveTodayResult(result);

  renderResult(result);
}

// ─── Result ──────────────────────────────────────────────────────

function renderResult(result) {
  // Date header
  const d = new Date();
  document.getElementById('result-date').textContent = d.toLocaleDateString('pt-BR', {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  document.getElementById('score-total').textContent = result.total;
  document.getElementById('score-max').textContent   = `/${MAX_SCORE}`;

  // Animated bar
  const pct = Math.round((result.total / MAX_SCORE) * 100);
  const bar = document.getElementById('score-bar');
  bar.style.width = '0%';
  setTimeout(() => { bar.style.width = `${pct}%`; }, 80);

  // Answers
  const list = document.getElementById('answers-list');
  list.innerHTML = '';
  result.scored.forEach(item => {
    const row = document.createElement('div');
    row.className = 'answer-row';

    const textHtml = item.text
      ? `<div class="answer-text">${escapeHtml(item.text)}</div>`
      : `<div class="answer-text empty">Sem resposta</div>`;

    const tagLabels = { unique: 'Única', repeated: 'Repetida' };
    const tagHtml = item.type !== 'empty'
      ? `<div class="answer-tag ${item.type}">${tagLabels[item.type]}</div>`
      : '';

    row.innerHTML = `
      <div class="answer-left">
        <div class="answer-category">${item.icon} ${item.category}</div>
        ${textHtml}
      </div>
      <div class="answer-right">
        <div class="answer-points ${item.type}">${item.points}</div>
        ${tagHtml}
      </div>
    `;
    list.appendChild(row);
  });

  // Wire buttons (clone to remove stale listeners)
  wireResultButtons(result);

  showScreen('screen-result');
}

function wireResultButtons(result) {
  ['btn-share-whatsapp', 'btn-home'].forEach(id => {
    const old = document.getElementById(id);
    const fresh = old.cloneNode(true);
    old.parentNode.replaceChild(fresh, old);
  });
  document.getElementById('btn-share-whatsapp').addEventListener('click', () => shareWhatsApp(result));
  document.getElementById('btn-home').addEventListener('click', initHome);
}

// ─── WhatsApp share ──────────────────────────────────────────────

function shareWhatsApp(result) {
  const emoji = result.total >= 55 ? '🏆' : result.total >= 40 ? '🎯' : result.total >= 20 ? '💪' : '😅';
  const filledBars = Math.round((result.total / MAX_SCORE) * 6);
  const bar = '🟥'.repeat(filledBars) + '⬛'.repeat(6 - filledBars);

  const rows = result.scored.map(s => {
    const mark = s.type === 'unique' ? '✅' : s.type === 'repeated' ? '🟡' : '❌';
    return `${mark} ${s.category}: ${s.text || '—'}`;
  });

  const lines = [
    `${emoji} *PAROU!* — Desafio Diário`,
    `Letra *${result.letter}* · ${new Date().toLocaleDateString('pt-BR')}`,
    `Pontuação: *${result.total}/${MAX_SCORE}*`,
    bar,
    '',
    ...rows,
  ];

  const text = encodeURIComponent(lines.join('\n'));
  window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener');
}

// ─── Util ────────────────────────────────────────────────────────

function escapeHtml(str) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(str));
  return d.innerHTML;
}

// ─── Boot ────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', initHome);
