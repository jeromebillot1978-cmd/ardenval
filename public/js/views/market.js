/**
 * Vue « Marché » : achat/vente à prix dynamiques (cours partagés par tous les
 * royaumes), marchands itinérants et caravanes vers les royaumes alliés.
 */
import { RESOURCE_INFO, RESOURCES, RARITIES, ITEM_SLOTS } from '/shared/gameData.js';
import { formatDuration } from '/shared/rules.js';
import { get } from '../api.js';
import { fmt, need, esc, openModal, closeModal } from '../ui.js';
import { cleanName } from '/shared/profanity.js';

let data = null;
let loadedAt = 0;
const TRADABLE = ['wood', 'stone', 'food', 'iron', 'crystal'];
let auctions = null;

/** Mini-graphique de l'historique des cours (24 points, 5 min chacun). */
function sparkline(hist, color) {
  if (!hist || hist.length < 2) return '';
  const w = 160, h = 40, min = Math.min(...hist), max = Math.max(...hist), span = Math.max(0.01, max - min);
  const pts = hist.map((v, k) => `${(k / (hist.length - 1)) * w},${h - 4 - ((v - min) / span) * (h - 8)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2"/></svg>`;
}

function priceCard(r, m, g, res) {
  const info = RESOURCE_INFO[r];
  const up = m.trend >= 0;
  const vsBase = Math.round(((m.price - m.base) / m.base) * 100);
  return `
    <article class="card market-card" data-res="${r}">
      <div class="card-head">
        <div class="medallion">${info.icon}</div>
        <div style="flex:1"><div class="card-title">${info.name}</div>
          <div class="muted" style="font-size:.85rem">Cours : <b class="${up ? 'ok' : 'bad'}">${m.price.toFixed(1).replace('.', ',')} 🪙</b> / 100 ${up ? '▲' : '▼'} <span class="${vsBase >= 0 ? 'bad' : 'ok'}">(${vsBase >= 0 ? '+' : ''}${vsBase} % vs référence)</span></div></div>
      </div>
      ${sparkline(m.hist, info.color)}
      <dl class="kv"><dt>Achat (100)</dt><dd>${m.buy.toFixed(1).replace('.', ',')} 🪙</dd><dt>Vente (100)</dt><dd>${m.sell.toFixed(1).replace('.', ',')} 🪙</dd><dt>Votre stock</dt><dd>${fmt(res[r])}</dd></dl>
      <div class="row">
        <input id="mk-${r}" data-keep type="number" min="10" step="100" value="500" style="flex:1"/>
        <button class="btn btn-sm" data-action="mk-max" data-res="${r}">Tout vendre</button>
      </div>
      <div class="row">
        <button class="btn btn-primary btn-sm" style="flex:1" data-action="mk-buy" data-res="${r}">Acheter</button>
        <button class="btn btn-gold btn-sm" style="flex:1" data-action="mk-sell" data-res="${r}">Vendre</button>
      </div>
    </article>`;
}

export function render(g, res) {
  const o = g.merchantOffer;
  const merchant = o ? `
    <section class="panel stack banner-gold" style="margin-bottom:1rem">
      <h3>🐫 ${esc(o.by || 'Marchand ambulant')}</h3>
      <p style="margin:0">Il propose <b>${fmt(o.getAmount)} ${RESOURCE_INFO[o.get].icon} ${RESOURCE_INFO[o.get].name}</b> contre <b>${fmt(o.giveAmount)} ${RESOURCE_INFO[o.give].icon} ${RESOURCE_INFO[o.give].name}</b>.</p>
      <div class="row"><span class="muted">Repart dans <b data-countdown="${o.expires}">${o.remaining} s</b></span><span class="spacer"></span>
      <button class="btn btn-gold btn-sm" data-action="merchant" ${need({ [o.give]: o.giveAmount })}>Accepter l’offre</button></div>
    </section>` : '';
  const caravans = g.caravans.length ? `
    <section class="panel" style="margin-top:1rem"><h3>🐪 Caravanes en route</h3>
      ${g.caravans.map((c) => `<div class="row"><span>Vers <b>${esc(c.to)}</b> : ${fmt(c.qty)} ${RESOURCE_INFO[c.give].icon} → ${fmt(c.getQty)} ${RESOURCE_INFO[c.get].icon}</span><span class="spacer"></span><b data-countdown="${g.serverTime + c.remaining * 1000}">${formatDuration(c.remaining)}</b></div>`).join('')}
    </section>` : '';

  if (!g.buildings.market) {
    return `<div class="section-head"><div><h2>⚖️ Marché</h2></div></div>${merchant}
      <section class="panel"><p>🔒 Construisez un <b>Marché</b> (onglet Royaume) pour acheter et vendre. Les caravanes vers les royaumes alliés se lancent depuis la carte.</p></section>${caravans}`;
  }
  return `
    <div class="section-head"><div><h2>⚖️ Marché d’Ardenval</h2>
      <p>Les cours bougent en direct et réagissent aux échanges de <b>tous</b> les royaumes. Commission : <b>${data ? Math.round(data.fee * 1000) / 10 : '…'} %</b> (baisse avec le niveau du Marché).</p></div>
      <button class="btn btn-sm" data-action="mk-reload">↻ Actualiser les cours</button></div>
    ${merchant}
    ${data ? `<div class="grid">${TRADABLE.map((r) => priceCard(r, data[r], g, res)).join('')}</div>` : '<p class="muted">Chargement des cours…</p>'}
    <section class="panel" style="margin-top:1rem"><h3>💡 Conseils de marchand</h3>
      <p class="muted" style="margin:0">Achetez quand le cours est sous la référence (vert), vendez quand il est au-dessus (rouge). Les grosses ventes font chuter le prix : fractionnez-les. Pour échanger à meilleur taux, ouvrez une ambassade avec un royaume allié sur la carte et envoyez des caravanes.</p>
    </section>
    ${auctionHTML(g)}
    ${caravans}`;
}

/** Hôtel des ventes : lots mis en vente par les autres joueurs, payés en or. */
function auctionHTML(g) {
  const rows = auctions || [];
  return `<section class="panel" style="margin-top:1rem">
    <div class="row"><h3 style="margin:0">🏦 Hôtel des ventes</h3><span class="muted">Ressources et objets entre joueurs · commission 5 % · 48 h</span><span class="spacer"></span>
      <button class="btn btn-sm btn-gold" data-action="ah-sell">Mettre en vente</button><button class="btn btn-sm" data-action="ah-reload">↻</button></div>
    ${!auctions ? '<p class="muted">Chargement…</p>' : rows.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Lot</th><th>Vendeur</th><th class="num">Prix</th><th></th></tr></thead><tbody>
    ${rows.map((a) => `<tr class="${a.mine ? 'me' : ''}"><td>${a.kind === 'item' ? `<b style="color:${a.rarityColor}">${a.item.icon} ${esc(a.item.name)}</b> <small class="muted">${RARITIES[a.item.rarity].name} · ${ITEM_SLOTS[a.item.slot].name} · niv. ${a.item.level}</small>`
    : `${RESOURCE_INFO[a.res].icon} <b>${fmt(a.qty)}</b> ${RESOURCE_INFO[a.res].name} <small class="muted">(${a.unit} 🪙/u)</small>`}</td>
      <td>${esc(cleanName(a.seller))}</td><td class="num">${fmt(a.price)} 🪙</td>
      <td>${a.mine ? `<button class="btn btn-sm btn-ghost" data-action="ah-cancel" data-id="${a.id}">Retirer</button>` : `<button class="btn btn-sm btn-primary" data-action="ah-buy" data-id="${a.id}" ${need({ gold: a.price })}>Acheter</button>`}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="muted">Aucun lot en vente. Soyez le premier marchand !</p>'}
  </section>`;
}
async function loadAuctions(ctx) {
  try { auctions = (await get('/world/auctions')).auctions; } catch (e) { ctx.toast('error', 'Hôtel des ventes', e.message); }
  ctx.rerender();
}
function sellModal(ctx) {
  const g = ctx.game();
  openModal(`<h2>🏦 Mettre en vente</h2><form id="ah-form" class="stack">
    <label>Type de lot<select id="ah-kind"><option value="res">Ressources</option>${(g.inventory || []).length ? '<option value="item">Objet de l’inventaire</option>' : ''}</select></label>
    <div id="ah-res" class="stack"><select id="ah-r">${RESOURCES.filter((r) => r !== 'gold').map((r) => `<option value="${r}">${RESOURCE_INFO[r].icon} ${RESOURCE_INFO[r].name}</option>`).join('')}</select>
    <input id="ah-qty" type="number" min="10" value="1000"/></div>
    <div id="ah-item" hidden><select id="ah-it">${(g.inventory || []).map((it) => `<option value="${it.id}">${it.icon} ${esc(it.name)} (${RARITIES[it.rarity].name})</option>`).join('')}</select></div>
    <label>Prix total en or<input id="ah-price" type="number" min="1" value="500"/></label>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn btn-ghost" id="ah-no">Annuler</button><button class="btn btn-gold">Mettre en vente</button></div></form>`, (root) => {
    const kind = root.querySelector('#ah-kind');
    kind.addEventListener('change', () => { root.querySelector('#ah-res').hidden = kind.value !== 'res'; root.querySelector('#ah-item').hidden = kind.value !== 'item'; });
    root.querySelector('#ah-no').addEventListener('click', closeModal);
    root.querySelector('#ah-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = { kind: kind.value, res: root.querySelector('#ah-r').value, qty: Math.floor(Number(root.querySelector('#ah-qty').value)), item: root.querySelector('#ah-it')?.value, price: Math.floor(Number(root.querySelector('#ah-price').value)) };
      closeModal();
      if (await ctx.act('/world/auction/list', body)) loadAuctions(ctx);
    });
  });
}

export async function load(ctx, force = false) {
  loadAuctions(ctx);
  if (!force && data && Date.now() - loadedAt < 20000) return;
  try { data = (await get('/game/market')).result; loadedAt = Date.now(); } catch (e) { ctx.toast('error', 'Marché', e.message); }
  ctx.rerender();
}

const qtyOf = (r) => Math.max(10, Math.floor(Number(document.getElementById(`mk-${r}`)?.value) || 0));
async function trade(side, r, ctx) {
  const out = await ctx.act('/game/market', { res: r, side, qty: qtyOf(r) });
  if (out?.result) {
    data = out.result.market;
    loadedAt = Date.now();
    ctx.toast('success', side === 'buy' ? 'Achat conclu' : 'Vente conclue', `${fmt(out.result.qty)} ${RESOURCE_INFO[r].name.toLowerCase()} ${side === 'buy' ? 'achetés' : 'vendus'} pour ${fmt(out.result.gold)} or.`);
    ctx.rerender();
  }
}

export const actions = {
  'ah-reload': (el, ctx) => loadAuctions(ctx),
  'ah-sell': (el, ctx) => sellModal(ctx),
  'ah-buy': async (el, ctx) => { if (await ctx.act('/world/auction/buy', { id: Number(el.dataset.id) })) loadAuctions(ctx); },
  'ah-cancel': async (el, ctx) => { if (await ctx.act('/world/auction/cancel', { id: Number(el.dataset.id) })) loadAuctions(ctx); },
  'mk-buy': (el, ctx) => trade('buy', el.dataset.res, ctx),
  'mk-sell': (el, ctx) => trade('sell', el.dataset.res, ctx),
  'mk-max': (el, ctx) => { document.getElementById(`mk-${el.dataset.res}`).value = Math.max(10, Math.floor(ctx.res()[el.dataset.res])); },
  'mk-reload': (el, ctx) => load(ctx, true),
  merchant: (el, ctx) => ctx.act('/game/merchant'),
};
