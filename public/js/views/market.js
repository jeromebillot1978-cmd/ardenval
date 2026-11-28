/**
 * Vue « Marché » : échanges de ressources et marchand ambulant.
 */
import { RESOURCES, RESOURCE_INFO, RESOURCE_VALUE } from '/shared/gameData.js';
import { fmt, formatPct } from './_helpers.js';
import { need } from '../ui.js';

/** Quantité reçue pour un échange (même formule que le serveur). */
export const quote = (from, to, amount, eff) => Math.floor(amount * (RESOURCE_VALUE[from] / RESOURCE_VALUE[to]) * eff);

const opt = (sel) => RESOURCES.map((r) => `<option value="${r}" ${r === sel ? 'selected' : ''}>${RESOURCE_INFO[r].icon} ${RESOURCE_INFO[r].name}</option>`).join('');

export function render(g, res) {
  const o = g.merchantOffer;
  const merchant = o ? `
    <section class="panel stack banner-gold" style="margin-bottom:1rem">
      <h3>🐫 Marchand ambulant</h3>
      <p style="margin:0">Il propose <b>${fmt(o.getAmount)} ${RESOURCE_INFO[o.get].icon} ${RESOURCE_INFO[o.get].name}</b> contre <b>${fmt(o.giveAmount)} ${RESOURCE_INFO[o.give].icon} ${RESOURCE_INFO[o.give].name}</b>.</p>
      <div class="row"><span class="muted">Repart dans <b data-countdown="${o.expires}">${o.remaining} s</b></span><span class="spacer"></span>
      <button class="btn btn-gold btn-sm" data-action="merchant" ${need({ [o.give]: o.giveAmount })}>Accepter l’offre</button></div>
    </section>` : '';

  if (!g.buildings.market) {
    return `<div class="section-head"><div><h2>⚖️ Marché</h2></div></div>${merchant}
      <section class="panel"><p>🔒 Construisez un <b>Marché</b> dans l’onglet Royaume pour échanger vos ressources.</p></section>`;
  }
  const eff = g.marketEfficiency;
  return `
    <div class="section-head"><div><h2>⚖️ Marché</h2><p>Taux de change actuel : <b>${formatPct(eff)}</b> de la valeur (améliorez le Marché pour l’augmenter).</p></div></div>
    ${merchant}
    <section class="panel stack" style="max-width:560px" id="trade-panel">
      <div class="row">
        <label style="flex:1">Je donne<select id="tr-from" data-keep>${opt('wood')}</select></label>
        <button class="btn" data-action="swap" title="Inverser" style="align-self:end">⇄</button>
        <label style="flex:1">Je reçois<select id="tr-to" data-keep>${opt('gold')}</select></label>
      </div>
      <label>Quantité<input id="tr-amount" data-keep type="number" min="10" step="10" value="100" /></label>
      <div class="row">
        ${[10, 25, 50, 100].map((p) => `<button class="btn btn-sm" data-action="pct" data-p="${p}">${p} %</button>`).join('')}
      </div>
      <div class="effect" id="tr-quote">—</div>
      <button class="btn btn-primary" data-action="trade">Échanger</button>
    </section>
    <section class="panel" style="max-width:560px;margin-top:1rem">
      <h3>Valeurs de référence</h3>
      <div class="row">${RESOURCES.map((r) => `<span class="pill">${RESOURCE_INFO[r].icon} ${RESOURCE_INFO[r].name} = ${RESOURCE_VALUE[r]}</span>`).join('')}</div>
    </section>`;
}

/** Met à jour l'aperçu de l'échange après chaque saisie. */
export function afterRender(root, ctx) {
  const panel = root.querySelector('#trade-panel');
  if (!panel) return;
  const upd = () => {
    const from = root.querySelector('#tr-from').value, to = root.querySelector('#tr-to').value;
    const amount = Math.floor(Number(root.querySelector('#tr-amount').value) || 0);
    const q = root.querySelector('#tr-quote');
    if (from === to) { q.innerHTML = 'Choisissez deux ressources différentes.'; return; }
    q.innerHTML = `Vous recevrez <b>${fmt(quote(from, to, amount, ctx.game().marketEfficiency))} ${RESOURCE_INFO[to].icon}</b> (stock : ${fmt(ctx.res()[from])} ${RESOURCE_INFO[from].icon})`;
  };
  panel.addEventListener('input', upd);
  upd();
}

export const actions = {
  swap: (el, ctx) => {
    const a = document.getElementById('tr-from'), b = document.getElementById('tr-to');
    [a.value, b.value] = [b.value, a.value];
    a.dispatchEvent(new Event('input', { bubbles: true }));
  },
  pct: (el, ctx) => {
    const from = document.getElementById('tr-from').value;
    const input = document.getElementById('tr-amount');
    input.value = Math.max(10, Math.floor(ctx.res()[from] * Number(el.dataset.p) / 100));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  },
  trade: async (el, ctx) => {
    const body = { from: ctx.val('tr-from'), to: ctx.val('tr-to'), amount: ctx.intOf('tr-amount') };
    const out = await ctx.act('/game/trade', body);
    if (out?.result) ctx.toast('success', 'Échange conclu', `Vous recevez ${fmt(out.result.received)} ${RESOURCE_INFO[body.to].name.toLowerCase()}.`);
  },
  merchant: (el, ctx) => ctx.act('/game/merchant'),
};
