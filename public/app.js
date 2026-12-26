(function () {
  'use strict';
  var api = window.PranalaStandaloneAdapter;
  var messagesEl = document.getElementById('messages');
  var promptEl = document.getElementById('prompt');
  var statusEl = document.getElementById('status');
  var sendButton = document.getElementById('send');
  var history = [];

  function addMessage(role, text) {
    var row = document.createElement('article');
    row.className = 'np-pr-message np-pr-message-' + role;
    var label = document.createElement('div');
    label.className = 'np-pr-message-label';
    label.textContent = role === 'user' ? 'Anda' : 'Pranala';
    var body = document.createElement('div');
    body.className = 'np-pr-message-body';
    body.textContent = text;
    row.append(label, body);
    messagesEl.appendChild(row);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  async function load() {
    try {
      var configResponse = await api.request('config');
      var config = await configResponse.json();
      document.getElementById('model-label').textContent = api.modelLabel(config.model);
      var stateResponse = await api.request('state');
      var saved = await stateResponse.json();
      history = Array.isArray(saved.state && saved.state.messages) ? saved.state.messages : [];
      history.forEach(function (message) { if (message.role === 'user' || message.role === 'assistant') addMessage(message.role, message.content); });
      if (!history.length) addMessage('assistant', 'Halo, saya Pranala. Ada yang bisa saya bantu?');
    } catch (_) {
      statusEl.textContent = 'API tidak terhubung';
      addMessage('assistant', 'Server Pranala belum dapat dihubungi. Periksa konfigurasi dan jalankan kembali server.');
    }
  }

  document.getElementById('composer').addEventListener('submit', async function (event) {
    event.preventDefault();
    var text = promptEl.value.trim();
    if (!text || sendButton.disabled) return;
    history.push({ role: 'user', content: text });
    addMessage('user', text);
    promptEl.value = '';
    sendButton.disabled = true;
    statusEl.textContent = 'Menjawab…';
    try {
      var response = await api.request('chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history }) });
      var result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Permintaan gagal');
      var answer = String(result.choices && result.choices[0] && result.choices[0].message && result.choices[0].message.content || 'Provider tidak mengembalikan jawaban.');
      history.push({ role: 'assistant', content: answer });
      addMessage('assistant', answer);
      await api.request('state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history }) });
      statusEl.textContent = 'Siap';
    } catch (error) {
      history.pop();
      addMessage('assistant', error.message || 'Permintaan gagal.');
      statusEl.textContent = 'Gagal';
    } finally { sendButton.disabled = false; promptEl.focus(); }
  });

  document.getElementById('new-chat').addEventListener('click', async function () {
    history = [];
    messagesEl.replaceChildren();
    addMessage('assistant', 'Chat baru siap. Apa yang ingin dibahas?');
    await api.request('state?scope=chats', { method: 'DELETE' });
  });
  document.getElementById('theme-toggle').addEventListener('click', function () {
    document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  });
  promptEl.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); document.getElementById('composer').requestSubmit(); }
  });
  load();
})();
