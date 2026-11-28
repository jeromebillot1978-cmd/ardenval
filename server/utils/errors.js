/**
 * Erreur métier : renvoyée au client avec un code HTTP et un message lisible.
 * Exemple : throw new GameError('Ressources insuffisantes');
 */
export class GameError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Garde : lève une GameError si la condition est fausse. */
export function assert(condition, message, status = 400) {
  if (!condition) throw new GameError(message, status);
}
