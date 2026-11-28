/**
 * ============================================================================
 *  Énigmes des Pierres de savoir — 64 questions (SERVEUR UNIQUEMENT)
 * ============================================================================
 *  Ce fichier n'est jamais envoyé au navigateur : les bonnes réponses
 *  restent secrètes. Les choix sont mélangés à chaque tirage.
 *   cat  : culture | histoire | strategie | logique
 *   diff : 1 facile · 2 moyen · 3 difficile
 *   a    : bonne réponse (doit figurer dans `c`)
 *   why  : explication affichée après la réponse
 * ============================================================================
 */
export const QUESTIONS = [
  // ------------------------------ Culture générale (20)
  { id: 'c1',  cat: 'culture', diff: 1, q: 'Quel est le plus grand océan du monde ?', c: ['Atlantique', 'Pacifique', 'Indien', 'Arctique'], a: 'Pacifique', why: 'Le Pacifique couvre environ un tiers de la surface du globe.' },
  { id: 'c2',  cat: 'culture', diff: 1, q: 'Combien de côtés compte un hexagone ?', c: ['5', '6', '7', '8'], a: '6', why: '« Hexa » signifie six en grec.' },
  { id: 'c3',  cat: 'culture', diff: 1, q: 'Quelle planète est surnommée « la planète rouge » ?', c: ['Vénus', 'Jupiter', 'Mars', 'Saturne'], a: 'Mars', why: 'Sa surface riche en oxyde de fer lui donne sa couleur rouge.' },
  { id: 'c4',  cat: 'culture', diff: 1, q: 'Quel est le plus grand mammifère du monde ?', c: ['L’éléphant d’Afrique', 'La baleine bleue', 'La girafe', 'Le cachalot'], a: 'La baleine bleue', why: 'Elle peut dépasser 25 mètres de long.' },
  { id: 'c5',  cat: 'culture', diff: 1, q: 'Qui a écrit « Les Misérables » ?', c: ['Émile Zola', 'Victor Hugo', 'Alexandre Dumas', 'Gustave Flaubert'], a: 'Victor Hugo', why: 'Le roman paraît en 1862.' },
  { id: 'c6',  cat: 'culture', diff: 1, q: 'Combien de joueurs une équipe de rugby à XV aligne-t-elle sur le terrain ?', c: ['11', '13', '15', '18'], a: '15', why: 'D’où le nom de « rugby à XV ».' },
  { id: 'c7',  cat: 'culture', diff: 1, q: 'Quel est le symbole chimique de l’or ?', c: ['Or', 'Au', 'Ag', 'Go'], a: 'Au', why: 'Du latin « aurum ».' },
  { id: 'c8',  cat: 'culture', diff: 2, q: 'Quel organe produit l’insuline ?', c: ['Le foie', 'Le pancréas', 'Les reins', 'La rate'], a: 'Le pancréas', why: 'Les cellules bêta des îlots de Langerhans du pancréas la sécrètent.' },
  { id: 'c9',  cat: 'culture', diff: 2, q: 'Qui a peint « La Joconde » ?', c: ['Michel-Ange', 'Raphaël', 'Léonard de Vinci', 'Botticelli'], a: 'Léonard de Vinci', why: 'Elle est conservée au musée du Louvre.' },
  { id: 'c10', cat: 'culture', diff: 2, q: 'Quel est le plus long fleuve de France ?', c: ['La Seine', 'Le Rhône', 'La Garonne', 'La Loire'], a: 'La Loire', why: 'Environ 1 000 km, entièrement en France.' },
  { id: 'c11', cat: 'culture', diff: 2, q: 'Combien d’os compte le squelette d’un adulte humain ?', c: ['186', '206', '226', '256'], a: '206', why: 'Un nouveau-né en a davantage, certains os fusionnent en grandissant.' },
  { id: 'c12', cat: 'culture', diff: 2, q: 'Quelle langue parle-t-on majoritairement au Brésil ?', c: ['Espagnol', 'Portugais', 'Français', 'Italien'], a: 'Portugais', why: 'Le Brésil fut une colonie portugaise.' },
  { id: 'c13', cat: 'culture', diff: 2, q: 'Quelle est la monnaie du Japon ?', c: ['Le yuan', 'Le won', 'Le yen', 'Le baht'], a: 'Le yen', why: 'Le yuan est chinois, le won coréen, le baht thaïlandais.' },
  { id: 'c14', cat: 'culture', diff: 2, q: 'Quel compositeur a écrit « Les Quatre Saisons » ?', c: ['Bach', 'Mozart', 'Vivaldi', 'Beethoven'], a: 'Vivaldi', why: 'Antonio Vivaldi, compositeur vénitien du XVIIIe siècle.' },
  { id: 'c15', cat: 'culture', diff: 2, q: 'Quelle est la capitale du Canada ?', c: ['Toronto', 'Montréal', 'Vancouver', 'Ottawa'], a: 'Ottawa', why: 'Ottawa a été choisie comme capitale par la reine Victoria en 1857.' },
  { id: 'c16', cat: 'culture', diff: 2, q: 'Quel métal est liquide à température ambiante ?', c: ['Le plomb', 'Le mercure', 'L’étain', 'Le zinc'], a: 'Le mercure', why: 'Il fond vers −39 °C.' },
  { id: 'c17', cat: 'culture', diff: 3, q: 'Quelle est la capitale de l’Australie ?', c: ['Sydney', 'Melbourne', 'Canberra', 'Perth'], a: 'Canberra', why: 'Canberra a été choisie comme compromis entre Sydney et Melbourne.' },
  { id: 'c18', cat: 'culture', diff: 3, q: 'Combien de cœurs possède une pieuvre ?', c: ['1', '2', '3', '8'], a: '3', why: 'Deux cœurs branchiaux et un cœur systémique.' },
  { id: 'c19', cat: 'culture', diff: 3, q: 'Quel est l’élément chimique le plus abondant dans l’univers ?', c: ['L’oxygène', 'L’hélium', 'Le carbone', 'L’hydrogène'], a: 'L’hydrogène', why: 'Il représente environ les trois quarts de la matière ordinaire.' },
  { id: 'c20', cat: 'culture', diff: 3, q: 'Quelle est la capitale de la Mongolie ?', c: ['Astana', 'Oulan-Bator', 'Bichkek', 'Tachkent'], a: 'Oulan-Bator', why: 'Astana est au Kazakhstan, Bichkek au Kirghizistan, Tachkent en Ouzbékistan.' },

  // ------------------------------ Histoire (17)
  { id: 'h1',  cat: 'histoire', diff: 1, q: 'En quelle année a eu lieu la prise de la Bastille ?', c: ['1776', '1789', '1799', '1815'], a: '1789', why: 'Le 14 juillet 1789.' },
  { id: 'h2',  cat: 'histoire', diff: 1, q: 'Qui fut sacré empereur des Français en 1804 ?', c: ['Louis XVI', 'Napoléon Ier', 'Charles X', 'Napoléon III'], a: 'Napoléon Ier', why: 'Le sacre eut lieu à Notre-Dame de Paris le 2 décembre 1804.' },
  { id: 'h3',  cat: 'histoire', diff: 1, q: 'Quel roi de France était surnommé le « Roi-Soleil » ?', c: ['Louis XIII', 'Louis XIV', 'Louis XV', 'François Ier'], a: 'Louis XIV', why: 'Il régna de 1643 à 1715.' },
  { id: 'h4',  cat: 'histoire', diff: 1, q: 'Quel mur est tombé en 1989 ?', c: ['Le mur d’Hadrien', 'Le mur de Berlin', 'La Grande Muraille', 'Le mur des Lamentations'], a: 'Le mur de Berlin', why: 'Le 9 novembre 1989.' },
  { id: 'h5',  cat: 'histoire', diff: 2, q: 'En quelle année Christophe Colomb atteint-il l’Amérique ?', c: ['1453', '1492', '1515', '1534'], a: '1492', why: 'Il accoste aux Bahamas le 12 octobre 1492.' },
  { id: 'h6',  cat: 'histoire', diff: 2, q: 'Quelle bataille de 1066 ouvre la conquête de l’Angleterre par Guillaume de Normandie ?', c: ['Azincourt', 'Hastings', 'Crécy', 'Bouvines'], a: 'Hastings', why: 'Guillaume y bat le roi Harold.' },
  { id: 'h7',  cat: 'histoire', diff: 2, q: 'Qui fut couronné empereur à Rome le jour de Noël de l’an 800 ?', c: ['Clovis', 'Charles Martel', 'Charlemagne', 'Pépin le Bref'], a: 'Charlemagne', why: 'Il est couronné par le pape Léon III.' },
  { id: 'h8',  cat: 'histoire', diff: 2, q: 'Quelle héroïne fit lever le siège d’Orléans en 1429 ?', c: ['Jeanne d’Arc', 'Aliénor d’Aquitaine', 'Blanche de Castille', 'Jeanne Hachette'], a: 'Jeanne d’Arc', why: 'Le siège est levé le 8 mai 1429.' },
  { id: 'h9',  cat: 'histoire', diff: 2, q: 'Quel texte anglais de 1215 limite le pouvoir du roi ?', c: ['La Magna Carta', 'Le Bill of Rights', 'L’Habeas Corpus', 'Le Domesday Book'], a: 'La Magna Carta', why: 'Le roi Jean sans Terre la scelle en 1215.' },
  { id: 'h10', cat: 'histoire', diff: 2, q: 'Quel roi franc fut baptisé à Reims ?', c: ['Clovis', 'Dagobert', 'Charlemagne', 'Hugues Capet'], a: 'Clovis', why: 'Baptisé par l’évêque Remi, vers 496-499.' },
  { id: 'h11', cat: 'histoire', diff: 2, q: 'Quelle épidémie ravagea l’Europe au milieu du XIVe siècle ?', c: ['Le choléra', 'La Peste noire', 'La grippe espagnole', 'La variole'], a: 'La Peste noire', why: 'Elle tua environ un tiers à la moitié des Européens entre 1347 et 1352.' },
  { id: 'h12', cat: 'histoire', diff: 2, q: 'Quel roi de France fut surnommé « Saint Louis » ?', c: ['Louis VI', 'Louis IX', 'Louis XI', 'Louis XII'], a: 'Louis IX', why: 'Il fut canonisé en 1297.' },
  { id: 'h13', cat: 'histoire', diff: 3, q: 'Combien de temps a duré la guerre de Cent Ans ?', c: ['100 ans', '106 ans', '116 ans', '126 ans'], a: '116 ans', why: 'De 1337 à 1453.' },
  { id: 'h14', cat: 'histoire', diff: 3, q: 'Quelle ville était la capitale de l’Empire byzantin ?', c: ['Rome', 'Athènes', 'Constantinople', 'Antioche'], a: 'Constantinople', why: 'L’actuelle Istanbul.' },
  { id: 'h15', cat: 'histoire', diff: 3, q: 'En quelle année Constantinople tombe-t-elle aux mains des Ottomans ?', c: ['1204', '1389', '1453', '1517'], a: '1453', why: 'Prise par le sultan Mehmed II le 29 mai 1453.' },
  { id: 'h16', cat: 'histoire', diff: 3, q: 'Quel ordre de moines-chevaliers fut dissous en 1312 ?', c: ['Les Hospitaliers', 'Les Templiers', 'Les Chevaliers teutoniques', 'L’ordre de Calatrava'], a: 'Les Templiers', why: 'Dissous par le pape Clément V au concile de Vienne.' },
  { id: 'h17', cat: 'histoire', diff: 3, q: 'Quelle dynastie régnait sur la France juste avant les Valois (1328) ?', c: ['Les Mérovingiens', 'Les Carolingiens', 'Les Capétiens directs', 'Les Bourbons'], a: 'Les Capétiens directs', why: 'À la mort de Charles IV le Bel, la couronne passe à Philippe VI de Valois.' },

  // ------------------------------ Stratégie (13)
  { id: 's1',  cat: 'strategie', diff: 1, q: 'Aux échecs, quelle pièce se déplace uniquement en diagonale ?', c: ['La tour', 'Le fou', 'Le cavalier', 'Le roi'], a: 'Le fou', why: 'Le fou reste toujours sur des cases de la même couleur.' },
  { id: 's2',  cat: 'strategie', diff: 1, q: 'Aux échecs, quelle pièce peut sauter par-dessus les autres ?', c: ['La dame', 'Le fou', 'Le cavalier', 'La tour'], a: 'Le cavalier', why: 'Il se déplace en « L » et saute les pièces.' },
  { id: 's3',  cat: 'strategie', diff: 1, q: 'Dans Ardenval, que rapporte chaque niveau du Mur d’enceinte ?', c: ['+8 % de production', '+8 % de défense et de vie en défense', '+8 % de population', '+8 % d’or'], a: '+8 % de défense et de vie en défense', why: 'Le mur protège vos troupes quand un raid frappe le royaume.' },
  { id: 's4',  cat: 'strategie', diff: 2, q: 'Qui a écrit « L’Art de la guerre » ?', c: ['Machiavel', 'Sun Tzu', 'Clausewitz', 'Vauban'], a: 'Sun Tzu', why: 'Traité militaire chinois de l’Antiquité.' },
  { id: 's5',  cat: 'strategie', diff: 2, q: 'Dans Ardenval, quelle unité est la plus efficace contre les archers ?', c: ['Le Paysan', 'L’Archer', 'Le Guerrier', 'Le Cavalier'], a: 'Le Cavalier', why: 'La cavalerie inflige ×1,5 de dégâts aux tireurs.' },
  { id: 's6',  cat: 'strategie', diff: 2, q: 'Dans Ardenval, quelle classe brise le mieux les charges de cavalerie ?', c: ['L’infanterie', 'Les tireurs', 'La cavalerie', 'Les bêtes'], a: 'L’infanterie', why: 'L’infanterie inflige ×1,35 de dégâts à la cavalerie.' },
  { id: 's7',  cat: 'strategie', diff: 2, q: 'Comment s’appelait la formation grecque en bloc serré de fantassins armés de lances ?', c: ['La tortue', 'La phalange', 'Le carré', 'La herse'], a: 'La phalange', why: 'Rendue célèbre par les hoplites puis par Philippe II de Macédoine.' },
  { id: 's8',  cat: 'strategie', diff: 2, q: 'Que signifie « assiéger » une place forte ?', c: ['L’attaquer par surprise', 'L’encercler pour la forcer à se rendre', 'La contourner', 'La fortifier'], a: 'L’encercler pour la forcer à se rendre', why: 'Le siège coupe la place de ses ravitaillements.' },
  { id: 's9',  cat: 'strategie', diff: 2, q: 'Quel principe consiste à réunir ses troupes contre un point faible de l’ennemi ?', c: ['La dispersion', 'La concentration des forces', 'L’attrition', 'Le repli stratégique'], a: 'La concentration des forces', why: 'Être plus fort à l’endroit décisif, même en étant moins nombreux au total.' },
  { id: 's10', cat: 'strategie', diff: 3, q: 'Quel général carthaginois franchit les Alpes avec des éléphants ?', c: ['Scipion', 'Hannibal', 'Hamilcar', 'Hasdrubal'], a: 'Hannibal', why: 'En 218 av. J.-C., pendant la deuxième guerre punique.' },
  { id: 's11', cat: 'strategie', diff: 3, q: 'Aux échecs, comment s’appelle le coup qui déplace le roi et une tour en même temps ?', c: ['La promotion', 'Le roque', 'La prise en passant', 'Le gambit'], a: 'Le roque', why: 'Le roi se déplace de deux cases vers la tour, qui passe de l’autre côté.' },
  { id: 's12', cat: 'strategie', diff: 3, q: 'À Azincourt (1415), quelle arme anglaise fut décisive ?', c: ['L’arbalète', 'L’arc long', 'Le canon', 'La pique'], a: 'L’arc long', why: 'Les archers anglais décimèrent la chevalerie française embourbée.' },
  { id: 's13', cat: 'strategie', diff: 3, q: 'Dans Ardenval, contre quel type d’ennemi la Carapace d’un boss réduit-elle les dégâts ?', c: ['L’infanterie', 'Les tireurs', 'La cavalerie', 'Le héros'], a: 'Les tireurs', why: 'Un boss à Carapace subit 50 % de dégâts en moins des tireurs : misez sur la mêlée.' },

  // ------------------------------ Logique (14)
  { id: 'l1',  cat: 'logique', diff: 1, q: 'Quel nombre complète la suite : 2, 4, 8, 16, … ?', c: ['18', '24', '32', '64'], a: '32', why: 'Chaque terme est le double du précédent.' },
  { id: 'l2',  cat: 'logique', diff: 1, q: 'Tous les chevaliers sont braves. Aldwin est chevalier. Donc…', c: ['Aldwin est brave', 'Tous les braves sont chevaliers', 'Aldwin n’est pas brave', 'On ne peut rien conclure'], a: 'Aldwin est brave', why: 'C’est un syllogisme : la règle générale s’applique au cas particulier.' },
  { id: 'l3',  cat: 'logique', diff: 1, q: 'Quel est le double de la moitié de 50 ?', c: ['25', '50', '75', '100'], a: '50', why: 'La moitié de 50 vaut 25, et son double 50.' },
  { id: 'l4',  cat: 'logique', diff: 2, q: 'Quel nombre suit : 1, 1, 2, 3, 5, 8, … ?', c: ['11', '12', '13', '15'], a: '13', why: 'Suite de Fibonacci : chaque terme est la somme des deux précédents (5 + 8).' },
  { id: 'l5',  cat: 'logique', diff: 2, q: 'Un berger a 17 moutons. Tous meurent sauf 9. Combien en reste-t-il ?', c: ['8', '9', '17', '0'], a: '9', why: '« Tous sauf 9 » : il en reste 9.' },
  { id: 'l6',  cat: 'logique', diff: 2, q: 'Combien de mois de l’année comptent au moins 28 jours ?', c: ['1', '6', '11', '12'], a: '12', why: 'Tous les mois ont au moins 28 jours.' },
  { id: 'l7',  cat: 'logique', diff: 2, q: 'Si 3 maçons bâtissent 3 murs en 3 jours, combien de jours faut-il à 1 maçon pour 1 mur ?', c: ['1', '3', '9', '1/3'], a: '3', why: 'Chaque maçon bâtit un mur en 3 jours.' },
  { id: 'l8',  cat: 'logique', diff: 2, q: 'Quelle lettre suit : A, C, E, G, … ?', c: ['H', 'I', 'J', 'K'], a: 'I', why: 'On saute une lettre à chaque fois.' },
  { id: 'l9',  cat: 'logique', diff: 2, q: 'Quel nombre suit : 3, 9, 27, 81, … ?', c: ['108', '162', '243', '324'], a: '243', why: 'On multiplie par 3 à chaque fois.' },
  { id: 'l10', cat: 'logique', diff: 3, q: 'Une brique pèse 1 kg plus la moitié de son propre poids. Combien pèse-t-elle ?', c: ['1,5 kg', '2 kg', '2,5 kg', '3 kg'], a: '2 kg', why: 'Si B = 1 + B/2, alors B/2 = 1, donc B = 2 kg.' },
  { id: 'l11', cat: 'logique', diff: 3, q: 'Une épée et un fourreau coûtent 110 pièces ; l’épée coûte 100 pièces de plus que le fourreau. Prix du fourreau ?', c: ['5 pièces', '10 pièces', '15 pièces', '50 pièces'], a: '5 pièces', why: 'F + (F + 100) = 110, donc F = 5 (et l’épée 105).' },
  { id: 'l12', cat: 'logique', diff: 3, q: 'Un nénuphar double de surface chaque jour et couvre le lac au 48e jour. Quel jour couvrait-il la moitié du lac ?', c: ['Le 24e', 'Le 36e', 'Le 46e', 'Le 47e'], a: 'Le 47e', why: 'Il double chaque jour : la veille du 48e, il couvrait la moitié.' },
  { id: 'l13', cat: 'logique', diff: 3, q: 'Dans une course, vous doublez le coureur classé 2e. Quelle est votre place ?', c: ['1re', '2e', '3e', 'On ne peut pas savoir'], a: '2e', why: 'Vous prenez la place de celui que vous doublez.' },
  { id: 'l14', cat: 'logique', diff: 3, q: 'Combien de fois peut-on soustraire 5 de 25 ?', c: ['Une seule fois', '4 fois', '5 fois', 'Une infinité'], a: 'Une seule fois', why: 'Après la première soustraction, on soustrait 5 de 20, plus de 25.' },
];

export const CATEGORIES = {
  culture: 'Culture générale', histoire: 'Histoire', strategie: 'Stratégie', logique: 'Logique',
};
