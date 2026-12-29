/**
 * NusaMetrics AI Assistant — Bubble Chat (Hermes-backed)
 * Hanya muncul di dashboard setelah login (Owner/Pegawai)
 */

(function () {
  'use strict';

  // ── Konfigurasi ───────────────────────────────────────────────
  var _apiBase = (typeof API_BASE !== 'undefined' && API_BASE)
    ? API_BASE
    : ((typeof window !== 'undefined' && window.NUSA_API_BASE && String(window.NUSA_API_BASE).trim()) || '../../backend/api.php');
  var CHAT_ENDPOINT = _apiBase + (_apiBase.indexOf('?') === -1 ? '?action=ai_chat' : '&action=ai_chat');
  var CONVERSATION_KEY = 'numetrics_conv_id';
  // Model default (gratis di Groq) — diset server-side, di sini hanya fallback label

  // ── Cek token (sama dengan api.js TokenStore) ─────────────────
  function getToken() {
    try { return localStorage.getItem('nexa_token'); } catch { return null; }
  }

  function isLoggedIn() {
    return getToken() !== null && getToken() !== '';
  }

  // ── Cek apakah halaman dashboard aktif ────────────────────────
  // Setiap halaman adalah <div class="page" id="page-xxx">,
  // yang aktif punya class "active".
  function isDashboardPage() {
    var activePage = document.querySelector('#main .page.active');
    if (!activePage) return false;
    // Tidak boleh landing page atau auth page
    if (activePage.id === 'landing-page' || activePage.id === 'auth-page') return false;
    return true;
  }

  // ── State ─────────────────────────────────────────────────────
  var isOpen = false;
  var conversationId = localStorage.getItem(CONVERSATION_KEY) || null;
  var isTyping = false;
  var _messages = [];
  var bubbleShown = false;

  // ── DOM ───────────────────────────────────────────────────────
  var bubble = document.createElement('div');
  bubble.id = 'ai-bubble';
  bubble.className = 'ai-bubble';
  bubble.setAttribute('aria-label', 'Buka asisten AI NusaMetrics');
  bubble.style.display = 'none';
  bubble.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="12" height="10" rx="2"/><line x1="6" y1="8" x2="6" y2="9"/><line x1="18" y1="8" x2="18" y2="9"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="9" y1="16" x2="15" y2="16"/></svg><span class="ai-bubble-badge" id="ai-bubble-badge" hidden>!</span>';

  var panel = document.createElement('div');
  panel.id = 'ai-panel';
  panel.className = 'ai-panel';
  panel.setAttribute('aria-hidden', 'true');
  panel.style.display = 'none';
  panel.innerHTML = '<div class="ai-panel-header"><div class="ai-avatar">NA</div><div class="ai-title"><div style="font-weight:700;font-size:15px;color:#FFFFFF">Nusa Asisten</div><div style="font-size:11px;color:#FFFFFF;opacity:0.9">Asisten Data &amp; Konsultan UMKM</div></div><button type="button" class="ai-close" aria-label="Tutup asisten" onclick="NusaMetricsAI.toggle()">&#215;</button></div><div class="ai-messages" id="ai-messages"></div><div class="ai-input-wrap"><textarea id="ai-input" rows="1" placeholder="Tanya skor, tim, atau kondisi UMKM Anda\u2026" aria-label="Ketik pesan ke Nusa Asisten"></textarea><button type="button" class="ai-send" aria-label="Kirim pesan" onclick="NusaMetricsAI.send()">Kirim</button></div>';

  // ── Tampilkan/sembunyikan bubble berdasarkan status login ───
  function updateVisibility() {
    var ok = isDashboardPage() && isLoggedIn();
    if (ok && !bubbleShown) {
      document.body.appendChild(bubble);
      document.body.appendChild(panel);
      bubbleShown = true;
      bubble.style.display = 'grid';
      bubble.addEventListener('click', toggle);
      var inputEl = document.getElementById('ai-input');
      inputEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          NusaMetricsAI.send();
        }
      });
      inputEl.addEventListener('input', function () {
        this.style.height = 'auto';
        this.style.height = this.scrollHeight + 'px';
      });
      document.addEventListener('click', function (e) {
        if (isOpen && !panel.contains(e.target) && !bubble.contains(e.target)) {
          closePanel();
        }
      });
    } else if (!ok && bubbleShown) {
      bubble.style.display = 'none';
      panel.style.display = 'none';
      isOpen = false;
    }
  }

  // ── Tampilan ──────────────────────────────────────────────────
  function toggle() {
    if (isOpen) closePanel(); else openPanel();
  }

  function openPanel() {
    isOpen = true;
    panel.setAttribute('aria-hidden', 'false');
    panel.style.display = 'flex';
    panel.classList.add('ai-panel-open');
    bubble.classList.add('ai-bubble-open');
    document.getElementById('ai-bubble-badge').hidden = true;
    document.getElementById('ai-input').focus();
    renderMessages();
  }

  function closePanel() {
    isOpen = false;
    panel.setAttribute('aria-hidden', 'true');
    panel.style.display = 'none';
    panel.classList.remove('ai-panel-open');
    bubble.classList.remove('ai-bubble-open');
  }

  // ── Pesan ─────────────────────────────────────────────────────
  function escapeHtml(text) {
    var div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function renderMessages() {
    var container = document.getElementById('ai-messages');
    container.innerHTML = '';
    if (_messages.length === 0) {
      _messages.push({
        role: 'assistant',
        content: 'Halo! Saya Nusa Asisten. Tanya apa saja tentang profil UMKM Anda, skor kesehatan, faktor yang paling lemah, progres pengisian tim, atau perbandingan dengan sektor sejenis.'
      });
    }
    _messages.forEach(function (m) {
      appendMessageUI(m.role, m.content, m.temp);
    });
    scrollBottom();
  }

  function appendMessageUI(role, text, temp) {
    var container = document.getElementById('ai-messages');
    var div = document.createElement('div');
    div.className = 'ai-msg ' + (role === 'user' ? 'ai-msg-user' : 'ai-msg-bot');
    if (temp) div.classList.add('ai-msg-temp');
    var escaped = escapeHtml(text).replace(/\n/g, '<br>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    div.innerHTML = escaped;
    container.appendChild(div);
    return div;
  }

  function scrollBottom() {
    var container = document.getElementById('ai-messages');
    container.scrollTop = container.scrollHeight;
  }

  function showTyping() {
    isTyping = true;
    var container = document.getElementById('ai-messages');
    var div = document.createElement('div');
    div.className = 'ai-msg ai-msg-bot ai-msg-typing';
    div.id = 'ai-typing';
    div.innerHTML = '<span></span><span></span><span></span>';
    container.appendChild(div);
    scrollBottom();
  }

  function hideTyping() {
    var el = document.getElementById('ai-typing');
    if (el) el.remove();
    isTyping = false;
  }

  function setBadge(count) {
    var badge = document.getElementById('ai-bubble-badge');
    if (!count) { badge.hidden = true; return; }
    badge.textContent = count;
    badge.hidden = false;
  }

  // ── Kirim pesan ───────────────────────────────────────────────
  async function send() {
    var input = document.getElementById('ai-input');
    var text = input.value.trim();
    if (!text || isTyping) return;

    input.value = '';
    input.style.height = 'auto';

    _messages.push({ role: 'user', content: text });
    appendMessageUI('user', text);
    scrollBottom();

    showTyping();

    try {
      var token = getToken();
      var headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;

      var payload = {
        message: text,
        conversation_id: conversationId,
      };

      var res = await fetch(CHAT_ENDPOINT, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        throw new Error('Sesi habis. Silakan login kembali.');
      }
      if (!res.ok) {
        throw new Error('Server merespons ' + res.status);
      }

      var data = await res.json();

      var botReply = (data.data && data.data.message) || data.message || '';
      var convId = (data.data && data.data.conversation_id) || data.conversation_id;

      if (convId) {
        conversationId = convId;
        localStorage.setItem(CONVERSATION_KEY, conversationId);
      }

      hideTyping();

      if (data.success && botReply) {
        _messages.push({ role: 'assistant', content: botReply });
        appendMessageUI('bot', botReply);
        scrollBottom();
        setBadge(0);
      } else {
        throw new Error(botReply || 'Balasan tidak valid.');
      }
    } catch (err) {
      hideTyping();
      var errMsg = 'Maaf, Nusa Asisten sementara tidak bisa merespons. (' + err.message + ')';
      _messages.push({ role: 'assistant', content: errMsg });
      appendMessageUI('bot', errMsg);
      scrollBottom();
      setBadge(1);
    }
  }

  // ── Ekspor global ─────────────────────────────────────────────
  window.NusaMetricsAI = {
    toggle: toggle,
    open: openPanel,
    close: closePanel,
    send: send,
    _messages: _messages,
    updateVisibility: updateVisibility,
  };

  // Auto-init
  function init() {
    updateVisibility();
    setInterval(updateVisibility, 2000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();