// ingresar.html as the small window Google answers to (027): Google puts the ID token in the address (#id_token=…).
// This hands it to the tab that asked, over a BroadcastChannel of this same site, wipes the address and closes. The
// tab checks that `estado` is the one it sent. Runs first, before anything else on the page.
(() => {
  const h = new URLSearchParams(location.hash.slice(1));
  const estado = h.get('state');
  if (!estado || !(h.has('id_token') || h.has('error'))) return;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const canal = new BroadcastChannel('utn:google');
    canal.postMessage({ estado, token: h.get('id_token') || '', error: h.get('error') || '' });
    canal.close();
  } catch {
    /* Without BroadcastChannel the tab that asked keeps waiting and offers to cancel. */
  }
  window.close();
  // A browser that does not let it close (opened as a tab): the page says it is done.
  document.documentElement.dataset.googleListo = '1';
})();
