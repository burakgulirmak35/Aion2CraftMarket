/* Aion2 Craft Market - the deadpan moon mascot in the top bar.
   Now and then it does one short thing: blink, side-eye, raise an eyebrow, a skeptical tilt or a sigh.
   It dozes off after a few idle minutes and wakes up on input, spins when clicked, and hops after a refresh.
   Light on purpose (the app runs next to the game): one CSS animation at a time, nothing while the window
   is hidden. With Windows animations turned off it only blinks and glances, slower. Settings can turn it off. */
const MASCOT_SVG = `<svg viewBox="0 0 512 512" aria-hidden="true">
  <defs>
    <radialGradient id="mascotBody" cx="0.3" cy="0.4" r="0.8"><stop offset="0" stop-color="#FFEB7A"/><stop offset="0.5" stop-color="#FFC62A"/><stop offset="1" stop-color="#F0960C"/></radialGradient>
    <mask id="mascotCut"><rect width="512" height="512" fill="#fff"/><circle cx="412" cy="150" r="168" fill="#000"/></mask>
    <clipPath id="mascotInside"><circle cx="240" cy="262" r="222"/></clipPath>
  </defs>
  <g class="m-body">
    <g mask="url(#mascotCut)">
      <circle cx="240" cy="262" r="228" fill="url(#mascotBody)" stroke="#B26400" stroke-width="18"/>
      <circle cx="412" cy="150" r="177" fill="none" stroke="#B26400" stroke-width="18" clip-path="url(#mascotInside)"/>
    </g>
    <path d="M70 230 C 74 160, 116 104, 176 74" fill="none" stroke="#FFF7CF" stroke-width="20" stroke-linecap="round" opacity=".85"/>
    <g class="m-brow" stroke="#2B1A08" stroke-width="17" stroke-linecap="round"><path d="M194 250 Q 250 222 308 232"/></g>
    <g class="m-eyes">
      <g stroke="#2B1A08" stroke-width="11" stroke-linejoin="round" fill="#fff">
        <path d="M58 290 L 170 284 Q 170 336 116 338 Q 62 338 58 290 Z"/>
        <path d="M196 282 L 304 274 Q 306 326 252 330 Q 200 332 196 282 Z"/>
      </g>
      <g class="m-pupils" fill="#2B1A08"><circle cx="150" cy="306" r="17"/><circle cx="285" cy="298" r="17"/></g>
    </g>
    <g class="m-sleep" stroke="#2B1A08" stroke-width="12" stroke-linecap="round" fill="none">
      <path d="M62 300 Q 114 320 168 296"/><path d="M200 292 Q 252 312 302 288"/>
    </g>
    <path class="m-mouth" d="M150 382 Q 180 404 214 380" fill="none" stroke="#2B1A08" stroke-width="13" stroke-linecap="round"/>
  </g>
  <g class="m-z" fill="#cfe0ff" font-family="Segoe UI, sans-serif" font-weight="800"><text x="380" y="300" font-size="110">z</text><text x="440" y="200" font-size="80">z</text></g>
</svg>`;

const Mascot = (() => {
  let el = null, timer = null, idleTimer = null, asleep = false, busy = false;
  const IDLE_MS = 3 * 60 * 1000;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const enabled = () => state.store?.settings?.mascot !== false;
  const MOVES = { blink: 450, glance: 1800, brow: 1600, tilt: 1700, sigh: 1800 };
  const GENTLE = ['blink', 'blink', 'glance'];
  const ALL = ['blink', 'blink', 'glance', 'glance', 'brow', 'tilt', 'sigh'];

  function play(name, ms) {
    if (!el || busy || asleep) return;
    busy = true;
    el.classList.add('m-' + name);
    setTimeout(() => { el?.classList.remove('m-' + name); busy = false; }, ms * (reduced() ? 1.5 : 1));
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      apply();
      if (enabled() && !document.hidden) {
        const pool = reduced() ? GENTLE : ALL;
        const name = pool[Math.floor(Math.random() * pool.length)];
        play(name, MOVES[name]);
      }
      schedule();
    }, (reduced() ? 25 : 14) * 1000 + Math.random() * 16000);
  }
  function sleep() { if (!el || asleep) return; asleep = true; el.classList.add('m-asleep'); }
  function wake() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(sleep, IDLE_MS);
    if (!asleep) return;
    asleep = false; el?.classList.remove('m-asleep');
    play('blink', MOVES.blink);
  }
  function mount() {
    const mark = document.querySelector('.brand-mark');
    if (!mark) return;
    el = document.createElement('button');
    el.className = 'mascot';
    el.type = 'button';
    el.title = uiText("Ay");
    el.innerHTML = MASCOT_SVG;
    el.addEventListener('click', () => { if (asleep) return wake(); busy = false; play(reduced() ? 'brow' : 'spin', reduced() ? MOVES.brow : 900); });
    mark.replaceWith(el);
    for (const ev of ['mousemove', 'keydown', 'mousedown', 'wheel']) document.addEventListener(ev, wake, { passive: true });
    wake();
    schedule();
    apply();
  }
  function apply() { if (el) el.hidden = !enabled(); }
  // A small hop when fresh prices arrive (skipped while asleep or with animations off).
  function cheer() { if (enabled() && !reduced() && !document.hidden) play('hop', 700); }
  return { mount, apply, cheer, play };
})();
Mascot.mount();
// The store loads after this script runs: apply the saved on/off setting once it is there.
(function waitStore() { if (state.store) Mascot.apply(); else setTimeout(waitStore, 200); })();
