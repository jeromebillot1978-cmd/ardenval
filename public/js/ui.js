/**
 * Petits utilitaires d'interface : échappement HTML, formatage des nombres,
 * coûts, notifications éphémères (toasts) et fenêtre modale.
 */
import { RESOURCES, RESOURCE_INFO } from '/shared/gameData.js';
import { iconSVG } from './art/icons.js';
import { i18n, numberFormat } from './i18n/index.js';
const ri = (r, size = 18) => iconSVG('resource', r, size);

/** Échappe une chaîne pour l'insérer sans risque dans du HTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** 12 345 (français) ou 12,345 (anglais) selon la langue active. */
export const fmt = (n) => numberFormat().format(Math.floor(n));
/** Virgule décimale en français, point en anglais. */
const dp = (s) => (i18n.lang === 'fr' ? s.replace('.', ',') : s);
/** 12,3 k / 1,2 M pour les grands nombres. */
export function short(n) {
  n = Math.floor(n);
  if (Math.abs(n) >= 1e6) return `${dp((n / 1e6).toFixed(1))} M`;
  if (Math.abs(n) >= 1e4) return `${dp((n / 1e3).toFixed(1))} k`;
  return fmt(n);
}
/** Nombre à une décimale, virgule française. */
export const dec = (n) => dp(n.toFixed(1));
/** Taux par minute avec signe. */
export const rate = (n) => `${n >= 0 ? '+' : ''}${dp(n.toFixed(1))}/min`;

/**
 * Pastilles de coût. Chaque pastille porte data-res/data-amt pour que le
 * minuteur global mette à jour sa couleur quand les ressources augmentent.
 */
export function costHTML(cost, resources) {
  return `<div class="costs">${RESOURCES.filter((r) => cost[r] > 0).map((r) => `
    <span class="cost ${resources[r] < cost[r] ? 'missing' : ''}" data-res="${r}" data-amt="${cost[r]}" title="${RESOURCE_INFO[r].name}">
      ${ri(r)} ${short(cost[r])}</span>`).join('')}</div>`;
}

/** Récompense en texte avec icônes. */
export function rewardHTML(reward) {
  return RESOURCES.filter((r) => reward[r]).map((r) => `<span class="pill">${ri(r)} ${short(reward[r])}</span>`).join(' ');
}

/** Attribut data-need (JSON) pour activer un bouton dès que le coût est payable. */
export const need = (cost) => `data-need='${JSON.stringify(cost)}'`;

/* ------------------------------- Toasts --------------------------------- */
const toastQueue = [];
export function toast(type, title, message = '', ms = 4500) {
  // Une fenêtre est ouverte : les messages (hors erreurs) attendent sa fermeture
  // au lieu de la recouvrir.
  const m = document.getElementById('modal');
  if (type !== 'error' && m && !m.hidden) { toastQueue.push([type, title, message, ms]); if (toastQueue.length > 6) toastQueue.shift(); return; }
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast t-${type}`;
  el.innerHTML = `<b>${esc(title)}</b>${esc(message)}`;
  box.prepend(el);
  // Sur téléphone, 2 messages au plus et plus courts : l'écran reste lisible.
  const small = window.innerWidth < 700;
  while (box.children.length > (small ? 2 : 4)) box.lastChild.remove();
  if (small) ms = Math.min(ms, 3500);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, ms);
  el.addEventListener('click', () => el.remove());
}

/* ------------------------------- Modale --------------------------------- */
let onCloseCb = null;
export function openModal(html, onMount, onClose) {
  const modal = document.getElementById('modal');
  modal.querySelector('.modal-card')?.classList.remove('modal-parchment');
  document.getElementById('modal-body').innerHTML = html;
  modal.hidden = false;
  onCloseCb = onClose || null;
  if (onMount) onMount(document.getElementById('modal-body'));
}
export function closeModal() {
  document.getElementById('modal').hidden = true;
  document.getElementById('modal-body').innerHTML = '';
  if (onCloseCb) { const cb = onCloseCb; onCloseCb = null; cb(); }
  // Messages mis en attente pendant la fenêtre (3 au plus, les plus récents).
  setTimeout(() => {
    if (!document.getElementById('modal').hidden) return;
    toastQueue.splice(0, toastQueue.length).slice(-3).forEach((t, i) => setTimeout(() => toast(...t), i * 250));
  }, 350);
}
export const isModalOpen = () => !document.getElementById('modal').hidden;

/** Confirmation asynchrone dans la modale. */
export function confirmBox(title, text, okLabel = 'Confirmer', danger = false) {
  return new Promise((resolve) => {
    let answered = false;
    openModal(`<h2>${esc(title)}</h2><p>${text}</p>
      <div class="row" style="justify-content:flex-end">
        <button class="btn btn-ghost" data-c="0">Annuler</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-c="1">${esc(okLabel)}</button>
      </div>`, (root) => {
      root.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => {
        answered = true; closeModal(); resolve(b.dataset.c === '1');
      }));
    }, () => { if (!answered) resolve(false); });
  });
}

/** Barre de progression d'un chantier (mise à jour par le minuteur global). */
export function timerBar(start, end) {
  return `<div class="progress"><i data-start="${start}" data-end="${end}" style="width:0%"></i></div>`;
}
