/** Dictionnaire anglais complet (assemblé à partir des différents fichiers). */
import ui from './ui.js';
import data from './data.js';
import server from './server.js';
import events from './events.js';
import regions from './regions.js';
import questions from './questions.js';

export default { ...questions, ...regions, ...events, ...server, ...data, ...ui };
