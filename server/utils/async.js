/**
 * Enveloppe une route asynchrone : toute erreur est transmise au
 * gestionnaire d'erreurs d'Express (Express 4 ne le fait pas tout seul).
 */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
