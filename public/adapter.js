(function (root) {
  'use strict';
  var VERSION = '1.10 · 25B';
  function base() { return String(root.PRANALA_API_BASE || '/api/admin/npanel/pranala').replace(/\/+$/, ''); }
  function endpoint(path) { return base() + (path ? '/' + String(path).replace(/^\/+/, '') : ''); }
  function request(path, options, retried) {
    var opts = Object.assign({ credentials: 'same-origin' }, options || {});
    var token = root.PRANALA_API_TOKEN || root.sessionStorage.getItem('pranala-api-token') || '';
    if (token) opts.headers = Object.assign({}, opts.headers || {}, { Authorization: 'Bearer ' + token });
    return root.fetch(endpoint(path), opts).then(function (response) {
      if (response.status !== 401 || retried || typeof root.prompt !== 'function') return response;
      var entered = root.prompt('Masukkan PRANALA_API_TOKEN untuk sesi ini:');
      if (!entered) return response;
      root.sessionStorage.setItem('pranala-api-token', entered);
      return request(path, options, true);
    });
  }
  function modelLabel(model) {
    var value = String(model || '').trim();
    var label = /^Pranala\b/i.test(value) ? value : 'Pranala' + (value ? ' ' + value : '');
    return label.indexOf(VERSION) >= 0 ? label : label + ' ' + VERSION;
  }
  root.PranalaStandaloneAdapter = Object.freeze({ endpoint: endpoint, request: request, modelLabel: modelLabel, version: VERSION });
})(window);
