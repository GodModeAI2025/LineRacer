// Reload the whole page even when it was opened with a #join invitation.
const loader = document.getElementById('loading');
const retry = document.getElementById('retry');
retry.onclick = () => location.reload();
const slow = setTimeout(() => {
  document.getElementById('loadText').textContent = 'Spieldaten werden noch geladen …';
  retry.hidden = false;
}, 12000);
try {
  const cover = new Image();
  cover.src = 'assets/lineracer.webp';
  const [game] = await Promise.all([import('./app.js?v=2.1.1'), cover.decode()]);
  if (!document.getElementById('gameStyle').sheet?.cssRules.length) throw Error('Stylesheet nicht geladen.');
  await document.fonts.ready;
  game.init();
  loader.hidden = true;
} catch (error) {
  console.error(error);
  loader.querySelector('.runway').hidden = true;
  document.getElementById('loadText').textContent = 'Spiel konnte nicht geladen werden.';
  retry.hidden = false;
} finally {
  clearTimeout(slow);
  if (loader.hidden) retry.hidden = true;
}
