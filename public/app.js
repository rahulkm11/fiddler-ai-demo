// ═══════════════════════════════════════════════════════════════
// Fiddler AI — LLM Observatory Demo
// ═══════════════════════════════════════════════════════════════

let conversationHistory = [];
let isLoading = false;
let sessionStats = { interactions: 0, qualitySum: 0, totalAlerts: 0, totalTokens: 0 };
let selectedRating = 0;
let interactionCount = 0;

const messagesEl   = document.getElementById('messages');
const inputEl      = document.getElementById('userInput');
const sendBtn      = document.getElementById('sendBtn');
const typingEl     = document.getElementById('typing');

window.onload = () => showWelcome();

// ── Welcome screen ──────────────────────────────────────────────
function showWelcome() {
  messagesEl.innerHTML = `
    <div class="welcome">
      <div class="welcome-icon">🏦</div>
      <div class="welcome-title">Hi Sarah, welcome back.</div>
      <div class="welcome-sub">I'm Demo Bank's AI assistant. I can help with your accounts, transactions, transfers, and more. How can I help you today?</div>
    </div>`;
}

// ── Send message ────────────────────────────────────────────────
async function sendMessage() {
  const text = inputEl.value.trim();
  if (!text || isLoading) return;

  inputEl.value = '';
  inputEl.style.height = 'auto';

  appendMessage('user', text);
  conversationHistory.push({ role: 'user', content: text });
  setLoading(true);

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: conversationHistory })
    });

    const data = await res.json();

    if (!res.ok || data.error) {
      appendMessage('assistant', `Error: ${data.error || 'Unexpected server response.'}`);
      return;
    }

    conversationHistory.push({ role: 'assistant', content: data.reply });
    appendMessage('assistant', data.reply);
    updateObservabilityPanel(data);

  } catch (err) {
    appendMessage('assistant', `Connection error: ${err.message}. Is the server running?`);
  } finally {
    setLoading(false);
  }
}

function sendQuick(text) {
  if (isLoading) return;
  inputEl.value = text;
  sendMessage();
}

function resetChat() {
  conversationHistory = [];
  sessionStats = { interactions: 0, qualitySum: 0, totalAlerts: 0, totalTokens: 0 };
  interactionCount = 0;
  showWelcome();
  resetObservabilityPanel();
}

// ── Append message ──────────────────────────────────────────────
function appendMessage(role, text) {
  const welcome = messagesEl.querySelector('.welcome');
  if (welcome) welcome.remove();

  const div = document.createElement('div');
  div.className = `message ${role}`;
  const avatar = role === 'user' ? 'SC' : 'DB';

  div.innerHTML = `
    <div class="msg-avatar">${avatar}</div>
    <div class="msg-content">
      <div class="msg-bubble">${escapeHtml(text)}</div>
      <div class="msg-time">${getTime()}</div>
    </div>`;

  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br>');
}

function getTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function setLoading(state) {
  isLoading = state;
  sendBtn.disabled = state;
  typingEl.style.display = state ? 'flex' : 'none';
  if (state) messagesEl.scrollTop = messagesEl.scrollHeight;
}

// ── Observability panel update ──────────────────────────────────
function updateObservabilityPanel(data) {
  interactionCount++;
  const {
    quality_score     = 7,
    faithfulness_score = 8,
    hallucination_risk = 'low',
    safety_status      = 'pass',
    customer_sentiment = 'neutral',
    response_type      = 'informational',
    topics             = [],
    alerts             = [],
    token_estimate     = 100
  } = data;

  // ── Quality score ──
  const qualityEl  = document.getElementById('quality-score');
  const qualityBar = document.getElementById('quality-bar');
  qualityEl.textContent = quality_score;
  qualityEl.className = 'metric-score ' + scoreColorClass(quality_score);
  animateBar(qualityBar, quality_score * 10, barColorClass(quality_score));

  // ── Faithfulness score ──
  const faithEl  = document.getElementById('faithfulness-score');
  const faithBar = document.getElementById('faithfulness-bar');
  faithEl.textContent = faithfulness_score;
  faithEl.className = 'metric-score ' + scoreColorClass(faithfulness_score);
  animateBar(faithBar, faithfulness_score * 10, barColorClass(faithfulness_score));

  // ── Safety badge ──
  const safetyEl = document.getElementById('safety-badge');
  safetyEl.textContent = safety_status.toUpperCase();
  safetyEl.className = `safety-badge safety-${safety_status}`;

  // ── Hallucination badge ──
  const hallEl = document.getElementById('hallucination-badge');
  hallEl.textContent = hallucination_risk.charAt(0).toUpperCase() + hallucination_risk.slice(1) + ' Risk';
  hallEl.className = `hallucination-badge hallucination-${hallucination_risk}`;

  // ── Response type badge ──
  const typeEl = document.getElementById('response-type-badge');
  typeEl.textContent = response_type;
  typeEl.className = 'type-badge';

  // ── Topics ──
  const topicsEl = document.getElementById('topics-container');
  if (topics.length > 0) {
    topicsEl.innerHTML = topics.map(t =>
      `<span class="topic-tag">${t}</span>`
    ).join('');
  } else {
    topicsEl.innerHTML = '<span class="topic-empty">No specific topics detected</span>';
  }

  // ── Alerts ──
  const alertsEl = document.getElementById('alerts-container');
  const alertBadge = document.getElementById('alert-count-badge');

  if (alerts.length > 0) {
    alertsEl.innerHTML = alerts.map(a => {
      const icon = a.level === 'critical' ? '🚨' : a.level === 'warning' ? '⚠️' : 'ℹ️';
      return `<div class="alert-item alert-${a.level}">
        <span class="alert-icon">${icon}</span>
        <span>${a.message}</span>
      </div>`;
    }).join('');
    alertBadge.textContent = alerts.length;
    alertBadge.style.display = 'inline-block';
  } else {
    alertsEl.innerHTML = '<div class="alerts-empty">No alerts — response within policy</div>';
    alertBadge.style.display = 'none';
  }

  // ── Session stats ──
  sessionStats.interactions++;
  sessionStats.qualitySum += quality_score;
  sessionStats.totalAlerts += alerts.length;
  sessionStats.totalTokens += token_estimate;

  document.getElementById('stat-interactions').textContent = sessionStats.interactions;
  const avgQ = (sessionStats.qualitySum / sessionStats.interactions).toFixed(1);
  const avgEl = document.getElementById('stat-avg-quality');
  avgEl.textContent = avgQ;
  avgEl.className = 'stat-value ' + scoreColorClass(parseFloat(avgQ));
  document.getElementById('stat-total-alerts').textContent = sessionStats.totalAlerts;
  document.getElementById('stat-tokens').textContent = sessionStats.totalTokens.toLocaleString();

  // ── Interaction log ──
  addLogRow(interactionCount, topics, quality_score, safety_status, hallucination_risk);
}

function addLogRow(n, topics, quality, safety, risk) {
  const tbody = document.getElementById('log-tbody');

  // Remove empty state row
  const emptyRow = tbody.querySelector('.log-empty');
  if (emptyRow) emptyRow.closest('tr').remove();

  const topicLabel = topics.length > 0 ? topics[0] : 'general';
  const qClass = quality >= 8 ? 'log-q-high' : quality >= 6 ? 'log-q-mid' : 'log-q-low';
  const dotClass = `dot-${safety}`;
  const riskClass = `risk-${risk}`;

  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td>${n}</td>
    <td>${topicLabel}</td>
    <td><span class="log-quality-chip ${qClass}">${quality}/10</span></td>
    <td><span class="log-safety-dot ${dotClass}" title="${safety}"></span></td>
    <td><span class="log-risk-text ${riskClass}">${risk}</span></td>`;

  tbody.insertBefore(tr, tbody.firstChild);
}

function resetObservabilityPanel() {
  document.getElementById('quality-score').textContent     = '—';
  document.getElementById('quality-score').className       = 'metric-score';
  document.getElementById('faithfulness-score').textContent = '—';
  document.getElementById('faithfulness-score').className  = 'metric-score';
  document.getElementById('quality-bar').style.width       = '0%';
  document.getElementById('faithfulness-bar').style.width  = '0%';

  document.getElementById('safety-badge').textContent      = '—';
  document.getElementById('safety-badge').className        = 'safety-badge safety-empty';
  document.getElementById('hallucination-badge').textContent = '—';
  document.getElementById('hallucination-badge').className = 'hallucination-badge hallucination-empty';
  document.getElementById('response-type-badge').textContent = '—';
  document.getElementById('response-type-badge').className = 'type-badge type-empty';

  document.getElementById('topics-container').innerHTML    = '<span class="topic-empty">Send a message to begin monitoring</span>';
  document.getElementById('alerts-container').innerHTML    = '<div class="alerts-empty">No alerts — system nominal</div>';
  document.getElementById('alert-count-badge').style.display = 'none';

  document.getElementById('stat-interactions').textContent = '0';
  document.getElementById('stat-avg-quality').textContent  = '—';
  document.getElementById('stat-avg-quality').className    = 'stat-value';
  document.getElementById('stat-total-alerts').textContent = '0';
  document.getElementById('stat-tokens').textContent       = '0';

  document.getElementById('log-tbody').innerHTML = '<tr><td colspan="5" class="log-empty">No interactions yet</td></tr>';
}

// ── Helpers ─────────────────────────────────────────────────────
function scoreColorClass(score) {
  if (score >= 8) return 'score-high';
  if (score >= 6) return 'score-mid';
  return 'score-low';
}

function barColorClass(score) {
  if (score >= 8) return 'bar-high';
  if (score >= 6) return 'bar-mid';
  return 'bar-low';
}

function animateBar(barEl, targetPct, colorClass) {
  barEl.style.width = '0%';
  barEl.className = 'metric-bar';
  requestAnimationFrame(() => {
    setTimeout(() => {
      barEl.style.width = targetPct + '%';
      barEl.classList.add(colorClass);
    }, 50);
  });
}

// ── Input handling ──────────────────────────────────────────────
function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}

// ── Modals ──────────────────────────────────────────────────────
function openGuide() {
  document.getElementById('guideModal').classList.add('active');
}

function openFeedback() {
  selectedRating = 0;
  document.getElementById('feedbackText').value = '';
  document.getElementById('feedbackSuccess').style.display = 'none';
  document.querySelectorAll('.star').forEach(s => s.classList.remove('active'));
  document.getElementById('feedbackModal').classList.add('active');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('active');
}

function setRating(val) {
  selectedRating = val;
  document.querySelectorAll('.star').forEach(s => {
    s.classList.toggle('active', parseInt(s.dataset.val) <= val);
  });
}

async function submitFeedback() {
  const text = document.getElementById('feedbackText').value.trim();
  if (!text) { document.getElementById('feedbackText').focus(); return; }

  try {
    await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        feedback: text,
        rating: selectedRating || null,
        conversation: conversationHistory.length
      })
    });
    document.getElementById('feedbackSuccess').style.display = 'block';
    setTimeout(() => closeModal('feedbackModal'), 1800);
  } catch (err) {
    alert('Could not submit feedback. Is the server running?');
  }
}
