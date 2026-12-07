/*
 * Embeddable launcher. Usage on any website:
 *   <script src="https://YOUR-APP/widget.js" data-token="ast_..." async></script>
 * Adds a floating button that opens the assistant in an iframe served from the app origin.
 */
(function () {
  var script = document.currentScript;
  if (!script) return;
  var token = script.getAttribute('data-token');
  if (!token) return console.error('[assistant-widget] missing data-token');
  var origin = new URL(script.src).origin;

  var frame = document.createElement('iframe');
  frame.src = origin + '/assistant/' + encodeURIComponent(token);
  frame.title = 'Assistant';
  frame.setAttribute('allow', 'clipboard-write');
  frame.style.cssText = 'position:fixed;right:20px;bottom:88px;width:min(400px,calc(100vw - 40px));height:min(620px,calc(100vh - 120px));border:0;border-radius:14px;box-shadow:0 12px 40px rgba(16,24,40,.25);background:#fff;display:none;z-index:2147483000';

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Open assistant');
  btn.textContent = 'Ask';
  btn.style.cssText = 'position:fixed;right:20px;bottom:20px;height:52px;padding:0 22px;border:0;border-radius:26px;background:#3a3df0;color:#fff;font:600 16px system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 20px rgba(58,61,240,.4);z-index:2147483001';
  btn.onclick = function () {
    var open = frame.style.display === 'none';
    frame.style.display = open ? 'block' : 'none';
    btn.textContent = open ? 'Close' : 'Ask';
  };

  document.body.appendChild(frame);
  document.body.appendChild(btn);
})();
