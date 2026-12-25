'use strict';
// GearCraft (equipment: weapons, armor, guards, accessories; crafts can fail) and ItemCraft (every other craft).
// Each opens a category grid (an icon with the name under it); a category opens its item list.
// The search box finds an item by name directly. Picking an item opens its craft tree.
const GROUP_ORDER = ['Equip_Weapon', 'Equip_Armor', 'Equip_Accessory', 'materials', 'Usable_001', 'Usable_Skin', 'Housing', 'Misc_001', 'other'];
function craftKind(id) { return equipmentGroup(item(id)) ? 'gear' : 'item'; }
function craftableIds(kind) {
  return Object.keys(state.store.recipes).filter(id => state.store.items[id]
    && recipesOf(id).some(r => r.type === 'craft' && r.ingredients?.length) && craftKind(id) === kind);
}
function craftGroup(id) { return equipmentGroup(item(id)) || recipeBrowserGroup(item(id)) || 'other'; }
function craftCategory(id) { return item(id).category || groupLabels()[craftGroup(id)] || uiText("Diğer"); }
function openCraftPicker(kind) {
  const ids = craftableIds(kind).sort((a, b) => marketName(a).localeCompare(marketName(b)));
  const cats = new Map();
  for (const id of ids) {
    const key = craftCategory(id);
    if (!cats.has(key)) cats.set(key, { name: key, group: craftGroup(id), ids: [] });
    cats.get(key).ids.push(id);
  }
  const order = g => (GROUP_ORDER.indexOf(g) + 1) || 99;
  const categories = [...cats.values()].sort((a, b) => order(a.group) - order(b.group) || a.name.localeCompare(b.name));
  const search = h('input', { type: 'search', placeholder: uiText("Item adı yaz ve seç") });
  const body = h('div', { class: 'craft-picker-body' });
  let current = null, limit = 200;
  const pick = id => { closeModal(); openItem(id); };
  const drawCats = () => {
    current = null;
    body.replaceChildren(h('div', { class: 'craft-cats' }, categories.map(c => {
      const sample = c.ids.find(id => item(id).image) || c.ids[0];
      return h('button', { class: 'craft-cat', title: fill("{name} · {n} item", { name: c.name, n: c.ids.length }), onclick: () => { limit = 200; drawList(c); } },
        iconEl(item(sample), 'lg'), h('span', { class: 'craft-cat-name', text: c.name }), h('small', { text: String(c.ids.length) }));
    })));
  };
  const drawList = (cat, q = '') => {
    current = cat;
    const pool = cat ? cat.ids : ids;
    const found = q ? pool.filter(id => marketName(id).toLowerCase().includes(q) || id.includes(q)) : pool;
    const rows = found.slice(0, limit).map(id => h('button', { class: 'craft-pick', onclick: () => pick(id) },
      iconEl(item(id), 'sm'), h('span', { class: 'craft-pick-main' }, h('span', { class: `grade-${item(id).grade || ''}`, text: marketName(id) }),
        h('small', { text: [craftCategory(id), recipesOf(id).map(r => String(r.name || '').match(/Elyos|Asmodian/)?.[0]).find(Boolean)].filter(Boolean).join(' · ') })),
      buyPrice(id) != null ? h('span', { class: 'craft-pick-price', text: fmt(buyPrice(id)) }) : null));
    if (found.length > limit) rows.push(h('button', { class: 'btn small', text: fill("+{n} item daha göster", { n: found.length - limit }), onclick: () => { limit += 300; drawList(cat, q); } }));
    body.replaceChildren(
      h('div', { class: 'craft-list-head' },
        cat || q ? h('button', { class: 'btn small', text: uiText("← Kategoriler"), onclick: () => { search.value = ''; drawCats(); } }) : null,
        h('strong', { text: cat ? cat.name : fill("\"{q}\" için sonuçlar", { q }) }), h('span', { class: 'muted small', text: fill("{n} item", { n: found.length }) })),
      h('div', { class: 'craft-list' }, rows.length ? rows : h('div', { class: 'muted', text: uiText("Sonuç yok.") })));
  };
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    limit = 200;
    if (q) drawList(null, q); else if (current) drawList(current); else drawCats();
  });
  const title = kind === 'gear' ? fill("GearCraft · ekipman · %{rate} başarı", { rate: +gearSuccessRate().toFixed(1) }) : 'ItemCraft';
  modal(title, h('div', { class: 'craft-picker' },
    h('p', { class: 'muted small', text: kind === 'gear'
      ? uiText("Silah, zırh, guard ve aksesuar. Craft yanabilir, maliyete yanma dahil. Oranı Ayarlar'dan değiştirebilirsin.")
      : uiText("Malzeme, iksir, yemek ve diğer bütün craftlar. Yanma hesaplanmaz.") }),
    search, body), [h('button', { class: 'btn', text: uiText("Kapat"), onclick: closeModal })]);
  $('#modalRoot .modal').classList.add('wide');
  drawCats();
}
$('#gearCraftBtn').addEventListener('click', () => openCraftPicker('gear'));
$('#itemCraftBtn').addEventListener('click', () => openCraftPicker('item'));
