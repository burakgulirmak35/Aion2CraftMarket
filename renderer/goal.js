'use strict';

// One active recipe per server. Stock stays available when changing the target.
const goalKey = () => 'craftGoal.' + serverKey();
function readGoal() {
  let g;
  try { g = JSON.parse(localStorage.getItem(goalKey())); } catch {}
  return { id: g?.id, recipe: g?.recipe, runs: goalCount(g?.runs) || 1, stock: { ...g?.stock } };
}
function goalCount(value) {
  return Math.min(9999999, Math.max(0, Math.floor(Number(value) || 0)));
}
function goalRecipes(id) {
  return recipesOf(id).filter(r => r.type === 'craft' && r.ingredients?.length);
}
function goalPlan(g) {
  if (!g.id) return null;
  const recipe = goalRecipes(g.id).find(r => r.id === g.recipe);
  if (!recipe) return null;
  const needs = new Map();
  for (const mat of recipe.ingredients) {
    const id = String(mat.itemId);
    needs.set(id, (needs.get(id) || 0) + g.runs * Number(mat.qty));
  }
  const fee = g.runs * (Number(recipe.fee) || 0);
  let total = fee, unknown = 0, ready = 0;
  const rows = Array.from(needs, ([id, need]) => {
    const have = goalCount(g.stock[id]);
    const missing = Math.max(0, need - have);
    if (!missing) ready++;
    const offers = [
      [manualPrice(id) != null ? uiText('Elle fiyat') + ' · Local' : 'Local', serverPrice(id)],
      [manualWorldPrice(id) != null ? uiText('Elle fiyat') + ' · World' : 'World', worldPrice(id)],
      ['NPC', npcPrice(id)]
    ].filter(([,v]) => Number.isFinite(v) && v >= 0).sort((a,b) => a[1] - b[1]);
    const [source, unit] = offers[0] || [];
    const cost = !missing ? 0 : unit == null ? null : unit * missing;
    if (cost == null) unknown++; else total += cost;
    return { id, need, have, missing, source, unit, cost };
  });
  return { rows, fee, total, unknown, ready, made: g.runs * (recipe.outputQty || 1), recipe };
}
function goalMoney(plan) {
  if (!plan.unknown) return fmt(plan.total) + ' Kinah';
  return plan.total ? fmt(plan.total) + ' Kinah + ?' : uiText('Fiyat eksik');
}
function refreshGoal() {
  const g = readGoal(), plan = goalPlan(g);
  const tile = $('#goalBtn');
  tile.title = uiText('Craft hedefi') + (plan ? ' · ' + marketName(g.id) : '');
  tile.querySelector('strong').textContent = plan ? marketName(g.id) : uiText('Craft hedefi');
  tile.querySelector('small').textContent = plan ? uiText('Gereken') + ' · ' + goalMoney(plan) : uiText('Takip etmek için ürün seç');
  tile.classList.toggle('empty', !plan);
  tile.style.setProperty('--progress', plan ? (100 * plan.ready / plan.rows.length) + '%' : '0%');
  const body = $('#goalBody');
  if (body && plan) drawGoal(body, g, plan);
}
function saveGoal(g) {
  localStorage.setItem(goalKey(), JSON.stringify(g));
  refreshGoal();
}
function goalButton(label, onclick, cls = '') {
  return h('button', { class: 'btn ' + cls, text: uiText(label), onclick });
}
function pickGoal() {
  const input = h('input', { type: 'search', placeholder: uiText('Ürün adı veya ID ara') });
  const list = h('div', { class: 'watch-options' });
  const options = Object.keys(state.store.recipes).filter(id => goalRecipes(id).length)
    .sort((a,b) => marketName(a).localeCompare(marketName(b)));
  const more = goalButton('Daha fazla göster', () => { limit += 60; draw(); });
  let limit = 60;
  const draw = () => {
    const q = input.value.trim().toLowerCase().replace(/^#/, '');
    const matches = options.filter(id => id.includes(q) || marketName(id).toLowerCase().includes(q));
    list.replaceChildren(...matches.slice(0, limit).map(id => h('button', { class: 'watch-option', dataset: { id },
      onclick: () => startGoal(id) }, iconEl(item(id), 'sm'), h('span', { text: marketName(id) }),
      h('small', { text: goalRecipes(id)[0].name || '#' + id }))));
    if (!matches.length) list.textContent = uiText('Sonuç yok.');
    more.hidden = matches.length <= limit;
  };
  input.oninput = () => { limit = 60; list.scrollTop = 0; draw(); };
  modal(uiText('Craft hedefi seç'), h('div', { class: 'watch-picker goal-picker' }, input, list, more),
    [goalButton('Kapat', closeModal)]);
  draw();
}
function startGoal(id) {
  const g = readGoal();
  if (g.id !== id || !goalPlan(g)) saveGoal({ ...g, id, recipe: goalRecipes(id)[0].id, runs: 1 });
  openGoal();
}
function openGoal() {
  const g = readGoal(), plan = goalPlan(g);
  if (!plan) return pickGoal();
  const body = h('div', { id: 'goalBody' });
  modal('★ ' + uiText('Craft hedefi'), body, [
    goalButton('Takibi bırak', () => { saveGoal({ stock: readGoal().stock }); closeModal(); }, 'ghost'),
    goalButton('Ürünü değiştir', pickGoal), goalButton('Kapat', closeModal, 'primary')
  ]);
  drawGoal(body, g, plan);
}
function drawGoal(body, g, plan) {
  // Keep the active number field and its caret when market prices refresh.
  const active = document.activeElement;
  const focusKey = body.contains(active) ? active.dataset.field : null;
  const caret = focusKey ? active.selectionStart : null;
  const empty = focusKey && active.value === '';
  function counter(key, name, value, min, set) {
    const change = n => { set(Math.max(min, goalCount(n))); saveGoal(g); };
    const field = h('input', { type: 'text', inputmode: 'numeric', maxlength: 7, value, dataset: { field: key },
      'aria-label': name, oninput: e => change(e.target.value.replace(/\D/g, '')),
      onblur: e => { e.target.value = value; } });
    return h('div', { class: 'goal-counter' },
      h('button', { text: '−', disabled: value <= min, 'aria-label': name + ' −', onclick: () => change(value - 1) }),
      field, h('button', { text: '+', disabled: value >= 9999999, 'aria-label': name + ' +', onclick: () => change(value + 1) }));
  }
  const recipes = goalRecipes(g.id);
  const method = recipes.length < 2 ? h('small', { text: plan.recipe.name }) :
    h('select', { onchange: e => { g.recipe = e.target.value; saveGoal(g); } },
      recipes.map((r,i) => h('option', { selected: r.id === g.recipe, value: r.id, text: (i+1) + ' · ' + r.name + ' ×' + r.outputQty })));
  body.replaceChildren(...[
    h('div', { class: 'goal-row goal-head' }, iconEl(item(g.id)),
      h('div', {}, h('strong', { text: marketName(g.id) + ' ×' + fmt(plan.made) }), method),
      h('div', {}, h('small', { text: uiText('Craft sayısı') }),
        counter('runs', uiText('Craft sayısı'), g.runs, 1, v => g.runs = v))),
    h('div', { class: 'goal-total' }, h('div', {}, uiText('Gereken') + ' · ' + plan.ready + '/' + plan.rows.length + ' ' + uiText('malzeme hazır'),
      h('small', { text: uiText('Craft ücreti') + ' · ' + fmt(plan.fee) + ' Kinah' })),
      h('strong', { text: goalMoney(plan) })),
    plan.unknown ? h('p', { class: 'goal-warning', text: uiText('Fiyatı bilinmeyen eksikler toplama dahil değil.') }) : null,
    h('div', { class: 'goal-grid muted' }, ['Malzeme','Elimde','Kalan tutar'].map(key => h('span', { text: uiText(key) }))),
    plan.rows.map(row => h('div', { class: 'goal-grid' },
      h('div', { class: 'goal-row' }, iconEl(item(row.id), 'sm'), h('div', {},
        h('strong', { text: marketName(row.id) + ' ×' + fmt(row.need) }),
        h('small', { text: row.missing ? uiText('Eksik') + ' ×' + fmt(row.missing) : '✓ ' + uiText('Hazır') }))),
      counter(row.id, marketName(row.id), row.have, 0, v => g.stock[row.id] = v),
      h('div', { class: row.missing ? '' : 'goal-ready' }, h('b', { text: row.cost == null ? uiText('Fiyat eksik') : fmt(row.cost) }),
        row.missing && row.source ? h('small', { text: row.source + ' · ' + fmt(row.unit) }) : null)))
  ].flat().filter(Boolean));
  if (focusKey) {
    const next = Array.from(body.querySelectorAll('input')).find(el => el.dataset.field === focusKey);
    if (next) {
      if (empty) next.value = '';
      next.focus({ preventScroll: true });
      next.setSelectionRange(caret, caret);
    }
  }
}
$('#goalBtn').addEventListener('click', openGoal);
