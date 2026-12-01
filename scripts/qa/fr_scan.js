(() => {
  const FR = /[éèàùêâôîçœÉÈÀ]|\b(le|la|les|des|du|un|une|et|vous|votre|vos|pour|avec|sur|est|niveau|royaume|aucun|aucune|encore|chaque|depuis|dans|cette|ce|ces|ou|par|mais|pas|plus|très|héros|bâtiment|armée)\b/i;
  const out = new Set();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const v = n.nodeValue.trim(); if (!v || !/[a-zà-ÿ]{2}/i.test(v)) continue;
    let e = n.parentElement, skip = false;
    for (; e; e = e.parentElement) { if (['SCRIPT','STYLE'].includes(e.tagName) || e.hasAttribute('data-noi18n') || e.hidden) { skip = true; break; } }
    if (skip) continue;
    if (FR.test(v)) out.add(v.slice(0, 160));
  }
  document.querySelectorAll('[title],[placeholder],[aria-label]').forEach((el) => { for (const a of ['title','placeholder','aria-label']) { const v = el.getAttribute(a); if (v && FR.test(v)) out.add('@' + a + ': ' + v.slice(0, 120)); } });
  return [...out];
})()
