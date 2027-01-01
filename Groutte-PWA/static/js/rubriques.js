import { app, el, estStaff, nombreNouveautes, notifier } from "./commun.js";
import { vueFiche, titreFiche } from "./fiche.js";
import { vueRembourser } from "./rembourser.js";
import { vueNotifications, vueAppli, vueReglages } from "./reglages.js";
import { vueAide } from "./aide.js";
import { vueCarnet, vueContact as vueFicheContact, titreContact, resumeCarnet } from "./carnet.js";
import { ecranComptes } from "./staff.js";
import { vueForum, ouvrirCreation, rafraichirSujet } from "./forum.js";
import { vueContact } from "./contact.js";
import { aPayerA, aConfirmerArgent, ecranArgent, resumeArgent, vuePayer } from "./argent.js";
import { ecranSejour, resumeSejour } from "./mon-sejour.js";
import { ecranRepas, resumeRepas } from "./repas.js";
import { ecranTournois, ecranRegles, resumeTournois } from "./tournois.js";
import { depensesVisibles, vueDepenses, vueSaisie, vueDepense, titreDepense, nouvelleDepense } from "./depenses.js";
import { vueMenuDetail, vueSaisieMenu, titreMenu } from "./menu.js";
import { nonLus } from "./pings.js";
import { lireCellesDe, vueNouveautes } from "./nouveautes.js";
import { vueFaq } from "./faq.js";
import { vueGiteSalle, vueSujet, titreSujet, resumeGiteSalle } from "./gite-salle.js";
import { vueReglagesCompta, resumeReglagesCompta } from "./reglages-compta.js";
import { vueValidation, vueValidationDepense, titreValidation, resumeValidation, enAttente } from "./validation.js";
import { ecranAnnonces, resumeAnnonces } from "./annonces.js";
import { vueSuivi, resumeSuivi } from "./suivi.js";
import { vueReglagesLlm, resumeReglagesLlm } from "./reglages-llm.js";
import { ecranDjset, montrerDjset, resumeDjset } from "./djset.js";
import { mentionPartage, resumePasserelle, vuePasserelle } from "./passerelle.js";
import { ecranCoffre, ecranPhotos, rafraichirDepot, resumeCoffre, resumePhotos } from "./depot.js";
import { vueAccueil } from "./accueil.js";
import { aLaSalle, resumeSalle, sansInternet } from "./lieu.js";
import { vueBienvenue, titreBienvenue } from "./bienvenue.js";
import { vueTournoi, vueRonde, vueJeu, titreTournoi, titreRonde, titreJeu, retourRonde, retourJeu, detailTournoi, resumeTournoi, tournoisJoues } from "./competitions.js";
import "./branchements.js";   // les réglages de Groutte dans la page commune (socle)
import "./horloge.js";   // sur la Raspberry de la salle : lui donner l'heure
import "./relais.js";   // porter à la salle les données du site

/* Les écrans de l'appli (ecran), ce que montre le panneau (groupesPanneau), ce qui se relit tout seul (A_RAFRAICHIR).
   Le reste (main.js, panneau.js) est générique.

   Une rubrique, une question : que dois-je payer, quand et où je dors, qu'est-ce qu'on mange. Elle s'ouvre sur un tableau
   de bord (tableau.js), et chaque bloc mène à une page courte, #rubrique/<page>. Les distinctions de gestion (gîte, salle,
   dépenses) restent dans le groupe Staff. */

/* Les adresses d'avant ce rangement : des notifications déjà reçues et des liens dans le forum les utilisent encore. */
const ANCIENNES = { comptes: "argent", creances: "argent", "rembourser-a": "payer", presence: "sejour", lits: "sejour/lit", direct: "tournois" };

/* Ce qu'affiche une adresse « #rubrique/argument ». Renvoie :
   - titre       : le grand titre de la page, ou le titre de la barre du haut pour un écran poussé ;
   - retour      : [lien, libellé] pour un écran poussé (barre avec flèche). « Annuler » : écran d'écriture ;
                   lien vide : on revient d'où l'on vient ;
   - action      : [icône, libellé, fonction] : la bulle ronde en bas à droite sur téléphone, en haut à droite sinon ;
   - avecEnvoi   : l'écran finit par une zone d'envoi collée en bas (zone-message.js) ;
   - lu          : la clé de nouveautés que cet écran marque comme lue ;
   - sansPanneau : ni panneau latéral ni burger (le guide de bienvenue : on n'en sort que par ses boutons) ;
   - liste       : ordinateur, avec un socle qui a l'interface de bureau : l'écran s'ouvre à droite de cette liste ;
   - detailVide  : ce que dit la place de droite quand rien n'est choisi dans la liste, ou la fonction qui la remplit ;
   - vue         : la fonction qui renvoie le contenu (éléments, tableaux d'éléments, ou rien). */
let etapeGuide = "";   // la dernière étape du guide affichée

/* La page où mène un lien, sans « # » : un ancien lien compte pour la page qui l'a remplacé. */
function adresseActuelle(lien) {
  const [rubrique, argument = ""] = lien.replace(/^#/, "").split("/");
  if (rubrique === "menu" && !argument) return "repas";
  return ANCIENNES[rubrique] || [rubrique, argument].filter(Boolean).join("/");
}

/* La couleur de la page (projet.css, « Une couleur par rubrique ») : celle de son entrée du menu. Le forum et l'accueil
   n'en ont pas : le forum reste tel quel, l'accueil montre toutes les autres. */
const FAMILLES = {
  argent: "argent payer depenses", sejour: "sejour", repas: "repas menu menu-modifier", tournois: "tournois tournoi-regles tournoi-jeu tournoi tournoi-ronde",
  souvenirs: "photos djset", ploucs: "carnet contact", reglages: "reglages faq notifications appli",
};
/* Les pages du staff : la rubrique dont elles s'occupent, en plus sombre. Annonces n'en a pas : la couleur du staff. */
const FAMILLES_STAFF = {
  "argent-staff": "reglages-compta reglages-llm validation suivi", "sejour-staff": "gite-salle",
  "tournois-staff": "tournoi tournoi-ronde", "ploucs-staff": "staff", "souvenirs-staff": "coffre", staff: "annonces passerelle",
};
function famille() {
  const ici = location.hash.slice(1).split("/")[0];   // l'adresse, pas la rubrique dessinée : sur ordinateur, la liste se dessine aussi
  const chercher = familles => Object.keys(familles).find(f => familles[f].split(" ").includes(ici));
  return (estStaff() && chercher(FAMILLES_STAFF)) || chercher(FAMILLES) || "";
}

/* L'écran demandé, avec la cloche en haut tant qu'il y a du nouveau (sauf dans le guide et sur la page qu'elle ouvre). */
export function ecran(rubrique, argument) {
  const e = choisirEcran(rubrique, argument);
  document.body.dataset.famille = e.sansPanneau ? "" : famille();
  if (!e.sansPanneau) lireCellesDe(adresseActuelle(`${rubrique}/${argument}`), adresseActuelle);
  const mention = !e.sansPanneau && mentionPartage(famille());
  if (mention) {
    const vue = e.vue;
    e.vue = () => [mention, vue()].flat(Infinity);   // main.js n'aplatit que trois niveaux : la mention en ajoute un
  }
  const n = nonLus();
  if (n && !e.outil && !e.sansPanneau && rubrique !== "pings") {
    e.outil = ["fa-cloche", `Quoi de neuf : ${n} à lire`, () => { location.hash = "#pings"; }];
  }
  return e;
}

const vueSansNotifications = () => [
  sansInternet("Pas de notifications à la salle : il n'y a pas internet. Rien n'est perdu, tout arrive dans Quoi de neuf."),
  el("a", { class: "btn large", href: "#pings" }, "Quoi de neuf"),
];

function choisirEcran(rubrique, argument) {
  // Première connexion : le guide remplace tout le site tant qu'il n'est pas fini ou passé (bienvenue.js).
  // Un lien vers une autre page (« Voir les Lits »...) laisse sur l'étape en cours.
  if (rubrique === "bienvenue") etapeGuide = argument;
  if (rubrique === "bienvenue" || app.etat.moi.guide_vu === false) {
    if (rubrique !== "bienvenue") {
      if (rubrique) notifier("Finis le guide (ou passe-le) pour aller sur le reste de l'appli.");
      location.replace("#bienvenue" + (etapeGuide ? "/" + etapeGuide : ""));
    }
    return { titre: titreBienvenue(etapeGuide), sansPanneau: true, vue: () => vueBienvenue(etapeGuide) };
  }
  etapeGuide = "";   // hors du guide : s'il revient (remis à zéro par le staff), il repart du début
  // Un menu précis (#menu/<id>) garde sa page ; la liste est maintenant dans Repas.
  const nouvelle = rubrique === "menu" && !argument ? "repas" : ANCIENNES[rubrique];
  if (nouvelle) {
    const [r, a = ""] = nouvelle.split("/");
    history.replaceState(history.state, "", "#" + nouvelle + (r === "payer" && argument ? "/" + encodeURIComponent(argument) : ""));
    return choisirEcran(r, r === "payer" ? argument : a);
  }
  if (rubrique === "fiche") {
    if (argument === "couchage") return choisirEcran("sejour", "affaires");
    if (titreFiche(argument)) return { titre: titreFiche(argument), retour: ["#fiche", "Ma fiche"], vue: () => vueFiche(argument) };
    return { titre: "Ma fiche", vue: () => vueFiche() };
  }
  if (rubrique === "rembourser") return { titre: "Moyen de paiement", retour: ["", "Retour"], vue: vueRembourser };
  if (rubrique === "") return { titre: "Accueil", vue: vueAccueil };
  if (rubrique === "carnet") {
    if (argument) return { titre: titreContact(argument), retour: ["#carnet", "Les ploucs"], vue: () => vueFicheContact(argument) };
    return { titre: "Les ploucs", vue: vueCarnet };
  }
  if (rubrique === "reglages") {
    return argument === "apparence" ? { titre: "Apparence et code", retour: ["#reglages", "Réglages"], vue: vueReglages } : { titre: "Réglages et aide", vue: vueAide };
  }
  if (rubrique === "notifications") return { titre: "Notifications", retour: ["#reglages", "Réglages"], vue: aLaSalle() ? vueSansNotifications : vueNotifications };
  if (rubrique === "appli") return { titre: "Installer l'appli", retour: ["#reglages", "Réglages"], vue: vueAppli };

  // Communauté
  if (rubrique === "forum") {
    if (argument === "nouveau") return { titre: "Nouveau post", retour: ["#forum", "Annuler"], vue: () => vueForum("nouveau") };
    if (argument) {
      const titre = app.etat.forum.find(s => s.id === argument)?.titre || "Post";
      return { titre, retour: ["#forum", "Forum"], avecEnvoi: true, lu: "forum/" + argument, vue: () => vueForum(argument) };
    }
    return { titre: "Forum", action: ["fa-ecrire", "Nouveau post", ouvrirCreation], vue: () => vueForum("") };
  }
  if (rubrique === "contact") return { titre: "Contacter le staff", retour: ["#carnet", "Les ploucs"], vue: vueContact };
  if (rubrique === "pings") return { titre: "Quoi de neuf", retour: ["#", "Accueil"], vue: vueNouveautes };

  // Argent
  if (rubrique === "argent") return ecranArgent(argument);
  if (rubrique === "payer") {
    const nom = aPayerA(argument);
    return { titre: nom ? `Payer ${nom}` : "Payer", retour: ["#argent", "Argent"], vue: () => vuePayer(nom) };
  }
  // Dépenses cachées (Réglages compta) : ni la liste ni la saisie, sauf pour le staff ; une dépense déjà liée reste lisible.
  if (rubrique === "depenses") {
    if (argument === "nouvelle" && depensesVisibles()) return { titre: "J'ai payé pour les autres", retour: ["#argent", "Argent"], vue: () => vueSaisie(null) };
    if (argument && argument !== "nouvelle") return { titre: titreDepense(argument), retour: ["#depenses", "Ce que j'ai payé"], vue: () => vueDepense(argument) };
    return { titre: "Ce que j'ai payé", retour: ["#argent", "Argent"], action: depensesVisibles() ? ["fa-ajouter", "J'ai payé pour les autres", nouvelleDepense] : null, vue: vueDepenses };
  }

  // Séjour et repas
  if (rubrique === "sejour") return ecranSejour(argument);
  if (rubrique === "repas") return ecranRepas(argument);
  if (rubrique === "menu") {
    if (argument === "nouveau") return { titre: "Je cuisine", retour: ["#repas", "Annuler"], vue: () => vueSaisieMenu("") };
    return { titre: titreMenu(argument), retour: ["#repas", "Repas"], lu: "menu/" + argument, vue: () => vueMenuDetail(argument) };
  }
  if (rubrique === "menu-modifier" && argument) return { titre: "Modifier le menu", retour: ["#menu/" + argument, "Annuler"], vue: () => vueSaisieMenu(argument) };

  // Tournois
  if (rubrique === "tournois") return ecranTournois(argument);
  if (rubrique === "tournoi-regles") return ecranRegles(argument);
  // La saisie d'un tournoi est au staff ; les autres arrivent sur la page qui le suit.
  if (rubrique === "tournoi" && argument && estStaff()) return { titre: titreTournoi(argument), vue: () => vueTournoi(argument), detailVide: detailTournoi(argument) };
  if (rubrique === "tournoi-ronde" && argument && estStaff()) return { titre: titreRonde(argument), retour: retourRonde(argument), liste: retourRonde(argument)[0], vue: () => vueRonde(argument) };
  if (rubrique === "tournoi") return ecranTournois(argument);
  if (rubrique === "tournoi-ronde") return ecranTournois(argument.replace(/-\d+$/, ""));
  if (rubrique === "tournoi-jeu" && argument) return { titre: titreJeu(argument), retour: retourJeu(argument), liste: estStaff() ? retourJeu(argument)[0] : null, vue: () => vueJeu(argument) };
  if (rubrique === "faq") return { titre: "Questions fréquentes", retour: ["#reglages", "Aide"], vue: () => vueFaq(argument) };

  // Souvenirs
  if (rubrique === "photos") return ecranPhotos(argument);
  if (rubrique === "djset") return ecranDjset(argument);

  // Staff
  if (estStaff()) {
    if (rubrique === "coffre") return ecranCoffre(argument);
    if (rubrique === "staff") return ecranComptes();
    if (rubrique === "annonces") return ecranAnnonces();
    if (rubrique === "passerelle") return { titre: "Site et salle", vue: vuePasserelle };
    if (rubrique === "suivi") return { titre: "Suivi des dépenses", vue: vueSuivi };
    if (rubrique === "reglages-llm") return { titre: "Réglages LLM", vue: vueReglagesLlm };
    if (rubrique === "gite-salle") {
      if (argument) return { titre: titreSujet(argument), retour: ["#gite-salle", "Gîte et salle"], liste: "#gite-salle", vue: () => vueSujet(argument) };
      return { titre: "Gîte et salle", vue: vueGiteSalle, detailVide: "Choisis une tuile pour la régler ici." };
    }
    if (rubrique === "reglages-compta") return { titre: "Réglages compta", vue: vueReglagesCompta };
    if (rubrique === "validation") {
      if (argument) return { titre: titreValidation(argument), retour: ["#validation", "Validation"], liste: "#validation", vue: () => vueValidationDepense(argument) };
      return { titre: "Validation des dépenses", vue: vueValidation, detailVide: "Choisis une dépense pour voir son ticket et la valider." };
    }
  }
  return choisirEcran("", "");
}

/* Le panneau latéral : des groupes (titre, classe) d'entrées, chacune de sa couleur (projet.css)
   { lien, icone, titre, resume, nouveau }. Une entrée false est ignorée (ex. réservée au staff). Le
   groupe Staff vient toujours en dernier, après les entrées de tout le monde. */
export function groupesPanneau() {
  const forum = nombreNouveautes("forum");
  const aValider = enAttente().filter(d => d.auteur !== app.moi).length;
  const tardifs = app.etat.gite.tardifs?.length || 0;
  return [
    { entrees: [
      { lien: "#", icone: "fa-accueil", titre: "Accueil", resume: resumeSalle() || "Quoi de neuf, à faire", nouveau: nonLus() },
      { lien: "#argent", icone: "fa-comptes", titre: "Argent", resume: resumeArgent(), nouveau: aConfirmerArgent() },
      { lien: "#sejour", icone: "fa-presence", titre: "Mon séjour", resume: resumeSejour() },
      { lien: "#repas", icone: "fa-repas", titre: "Repas", resume: resumeRepas(), nouveau: nombreNouveautes("menu") },
      { lien: "#tournois", icone: "fa-tournois", titre: "Tournois", resume: resumeTournois() },
      { lien: "#photos", icone: "fa-photos", titre: "Photos et vidéos", resume: resumePhotos() },
      montrerDjset() && { lien: "#djset", icone: "fa-musique", titre: "DJ set", resume: resumeDjset() },
      { lien: "#forum", icone: "fa-forum", titre: "Forum", resume: forum ? `${forum} fil${forum > 1 ? "s" : ""} avec du nouveau` : "Règles, orga et blabla", nouveau: forum },
      { lien: "#carnet", icone: "fa-carnet", titre: "Les ploucs", resume: resumeCarnet() },
      { lien: "#reglages", icone: "fa-reglages", titre: "Réglages et aide", resume: "Notifications, thème, questions" },
    ] },
    { titre: "Staff", classe: "groupe-admin", entrees: [
      estStaff() && { lien: "#staff", icone: "fa-staff", titre: "Comptes", resume: "Droits, codes, rôles, journal" },
      estStaff() && { lien: "#gite-salle", icone: "fa-gite", titre: "Gîte et salle", resume: resumeGiteSalle(), nouveau: tardifs },
      estStaff() && { lien: "#reglages-compta", icone: "fa-categories", titre: "Réglages compta", resume: resumeReglagesCompta() },
      estStaff() && { lien: "#reglages-llm", icone: "fa-llm", titre: "Réglages LLM", resume: resumeReglagesLlm() },
      estStaff() && { lien: "#validation", icone: "fa-valider", titre: "Validation des dépenses", resume: resumeValidation(), nouveau: aValider },
      estStaff() && { lien: "#suivi", icone: "fa-suivi", titre: "Suivi des dépenses", resume: resumeSuivi() },
      estStaff() && { lien: "#annonces", icone: "fa-annonces", titre: "Annonces", resume: resumeAnnonces() },
      estStaff() && { lien: "#coffre", icone: "fa-dossier", titre: "Fichiers du staff", resume: resumeCoffre() },
      estStaff() && { lien: "#passerelle", icone: "fa-hors-ligne", titre: "Site et salle", resume: resumePasserelle() },
      ...(estStaff() ? tournoisJoues().map(t => ({ lien: "#tournoi/" + t.id, icone: t.format === "scores" ? "fa-jeux" : "fa-tournois", titre: t.nom, resume: resumeTournoi(t) })) : []),
    ] },
  ];
}

/* Relus toutes les 30 s et au retour sur l'appli, en plus de l'état général : les détails chargés à part. */
export const A_RAFRAICHIR = [rafraichirSujet, rafraichirDepot];
