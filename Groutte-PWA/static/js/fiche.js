import { app, el, icone, avatar, compte, saisie, oublier, envoyer, televerser, reduireImage, notifier, afficher } from "./commun.js";

/* #fiche : Ma fiche, comme les Réglages de l'iPhone. L'identité et le contact d'abord, puis une ligne par partie, qui
   dit ma réponse actuelle et ouvre une page courte (#fiche/partage, #fiche/couchage...). Chaque champ s'enregistre dès qu'on le
   quitte (pas de bouton « Enregistrer »). Le nom ne se change pas ici : c'est le staff qui le corrige.
   Le thème et le mode sont dans Réglages. */

const ICONES = { prenom: "fa-fiche", pseudo: "fa-fiche", discord: "fa-discord", telephone: "fa-appeler", allergies: "fa-regime" };

/* Un champ texte : enregistré quand on le quitte, s'il a changé. */
function champ(m, cle, libelle, props = {}) {
  const entree = saisie("fiche." + cle, { valeur: m[cle] || "", placeholder: libelle, "aria-label": libelle, ...props });
  entree.addEventListener("change", async () => {
    if (await envoyer("profil", { [cle]: entree.value }, { siLibre: true })) oublier("fiche." + cle);
  });
  return el("label", { class: "ligne ligne-contact" },
    el("span", { class: "icone-contact" }, icone(ICONES[cle] || "fa-info")),
    el("span", { class: "ligne-texte" }, el("span", { class: "libelle-contact" }, libelle), entree));
}

function interrupteur(libelle, actif, changer, detail) {
  const coche = el("input", { type: "checkbox", role: "switch", checked: actif });
  coche.onchange = () => changer(coche.checked);
  return el("label", { class: "ligne" }, el("span", { class: "ligne-texte" }, libelle, detail && el("span", { class: "doux petit" }, detail)), coche);
}

/* Un sélecteur de photo : réduite dans le navigateur (512 px) puis envoyée ; elle remplace l'ancienne. */
function choixPhoto() {
  const entree = el("input", { type: "file", accept: "image/*", class: "cache" });
  entree.onchange = async () => {
    const fichier = entree.files[0];
    entree.value = "";
    if (!fichier) return;
    notifier("Envoi de la photo...", true);
    if (await televerser({ type: "avatar" }, await reduireImage(fichier, 512))) { afficher(); notifier("Photo enregistrée.", true); }
  };
  return entree;
}

/* La photo, qu'on touche pour la changer, et le nom en lecture seule. */
export function tete(m) {
  return el("section", { class: "contact-tete" },
    el("label", { class: "photo-modifiable", title: "Changer la photo" }, avatar(m.nom, 112), choixPhoto()),
    el("h1", {}, m.nom),
    el("div", { class: "rangee" },
      el("label", { class: "discret" }, m.avatar ? "Changer la photo" : "Ajouter une photo", choixPhoto()),
      m.avatar && el("button", { class: "discret danger", type: "button", onclick: () => { if (confirm("Retirer ta photo ?")) envoyer("avatar/supprimer"); } }, "Retirer")),
    el("p", { class: "doux petit" }, "Ton nom ne se change pas ici : demande au staff s'il y a une faute."));
}

/* Les catégories de dépenses (Réglages compta) : obligatoires sans case, facultatives avec un interrupteur.
   Une catégorie supprimée que j'avais cochée reste affichée, pour que je voie pourquoi j'ai payé. */
function partage(m) {
  const { categories, supprimees } = app.etat.categories;
  const cochees = m.categories || [];
  const changer = (id, actif) => envoyer("profil", {
    categories: actif ? [...cochees, id] : cochees.filter(x => x !== id),
  });
  if (app.etat.gite.exempte_communaute) {
    return el("div", { class: "liste-groupee" }, el("div", { class: "ligne" },
      el("span", { class: "ligne-texte" }, "Tu es exempté des dépenses de la communauté", el("span", { class: "doux petit" }, "Une décision du staff : tu ne participes à aucune catégorie."))));
  }
  return el("div", { class: "liste-groupee" },
    categories.filter(c => c.type !== "speciale").map(c => c.type === "obligatoire"
      ? el("div", { class: "ligne" }, el("span", { class: "ligne-texte" }, c.nom), el("span", { class: "ligne-valeur" }, "Tu participes d'office"))
      : [interrupteur(c.nom, cochees.includes(c.id), actif => changer(c.id, actif)),
        c.sam && !cochees.includes(c.id) && el("div", { class: "ligne encart-sam" }, el("span", { class: "ligne-texte petit" },
          "Tu ne bois pas ? Propose-toi SAM pour un soir, et merci d'avance : grâce à toi, tout le monde rentre en sécurité."))]),
    supprimees.filter(c => c.type === "facultative" && cochees.includes(c.id)).map(c => el("div", { class: "ligne" },
      el("span", { class: "ligne-texte" }, c.nom, el("span", { class: "doux petit" }, "Catégorie supprimée : tu y participais")))));
}

/* Couchage : ce que j'apporte pour dormir. « Non renseigné » n'est pas zéro : seuls les non renseignés sont signalés
   (Lits, Annonces). */
function couchage(m) {
  const choix = (objet, libelle, detail) => {
    const valeur = m[objet];
    const liste = el("select", { class: "choix-couchage", "aria-label": libelle },
      el("option", { value: "", selected: valeur === null || valeur === undefined }, "non renseigné"),
      Array.from({ length: 11 }, (_, n) => el("option", { value: String(n), selected: valeur === n }, String(n))));
    liste.onchange = () => envoyer("profil", { [objet]: liste.value === "" ? null : Number(liste.value) });
    return el("label", { class: "ligne" }, el("span", { class: "ligne-texte" }, libelle, detail && el("span", { class: "doux petit" }, detail)), liste);
  };
  return el("div", { class: "liste-groupee" }, choix("matelas", "Matelas"), choix("duvets", "Duvets", "ou couettes, couvertures"));
}

/* Les blocs de la fiche, repris tels quels par le guide de la première connexion (bienvenue.js). */
export const blocIdentite = m => [
  el("h2", {}, "Identité"),
  el("div", { class: "liste-groupee" },
    champ(m, "prenom", "Prénom", { maxlength: 40, autocomplete: "given-name" }),
    champ(m, "pseudo", "Pseudo", { maxlength: 40, autocomplete: "nickname" })),
  el("h2", {}, "Contact"),
  el("div", { class: "liste-groupee" },
    champ(m, "discord", "Discord", { maxlength: 40, autocomplete: "off", spellcheck: "false" }),
    champ(m, "telephone", "Téléphone", { maxlength: 20, type: "tel", autocomplete: "tel" })),
];

export const blocPartage = m => [
  el("h2", {}, "Ce que je partage"),
  partage(m),
  el("p", { class: "doux petit note" }, "Une coche ne vaut que pour les dépenses validées ensuite. ", el("a", { href: "#faq/categories" }, "Comment ça marche ?")),
];

export const blocAlimentation = m => [
  el("h2", {}, "Alimentation"),
  el("div", { class: "liste-groupee" },
    app.etat.regimes.map(r => interrupteur(r, m.regimes.includes(r), actif => {
      const choisis = actif ? [...m.regimes, r] : m.regimes.filter(x => x !== r);
      envoyer("profil", { regimes: choisis });
    })),
    champ(m, "allergies", "Allergies", { maxlength: 300 })),
];

export const blocCouchage = m => [
  el("h2", {}, "Couchage"),
  couchage(m),
  el("p", { class: "doux petit note" }, "Ce que tu apportes pour dormir. Un matelas gonflable 2 places compte pour 2 matelas si tu es d'accord pour le partager. Ce que tu apportes n'est compté que les nuits où tu es là. ",
    el("a", { href: "#lits" }, "Voir les Lits")),
];

const blocPhotos = m => [
  el("div", { class: "liste-groupee" },
    interrupteur("D'accord pour apparaître sur les photos et vidéos", m.photo_ok !== false,
      actif => envoyer("profil", { photo_ok: actif }), "Une simple information pour les autres : rien n'est bloqué.")),
];

/* Les rôles automatiques (staff, hébergeur...) ne sont pas montrés : on ne peut rien y faire ici. */
const mesRoles = (m, type) => app.etat.roles.filter(r => r.type === type && m.roles.includes(r.id));

const blocRoles = m => [
  el("div", { class: "liste-groupee" },
    app.etat.roles.filter(r => r.type === "libre").map(r =>
      interrupteur(r.nom, m.roles.includes(r.id), actif => envoyer("roles/miens", { role: r.id, actif }))),
    mesRoles(m, "staff").map(r => el("div", { class: "ligne" }, el("span", { class: "ligne-texte" }, r.nom),
      el("span", { class: "ligne-valeur" }, "attribué par le staff")))),
  el("p", { class: "doux petit note" }, "Tes rôles s'affichent dans le carnet d'adresses. Ils ne donnent aucun droit sur l'appli."),
];

/* Ce que disent les lignes de Ma fiche : ma réponse actuelle, pour n'ouvrir que ce qui est à changer. */
const liste = (noms, vide) => noms.join(", ") || vide;

function resumePartage(m) {
  if (app.etat.gite.exempte_communaute) return "Exempté";
  return liste(app.etat.categories.categories.filter(c => c.type === "obligatoire" || (c.type === "facultative" && (m.categories || []).includes(c.id)))
    .map(c => c.nom), "Rien");
}

function resumeCouchage(m) {
  if (m.matelas == null || m.duvets == null) return "À renseigner";
  const compter = (n, mot) => n > 0 && `${n} ${mot}${n > 1 && !mot.endsWith("s") ? "s" : ""}`;
  return liste([compter(m.matelas, "matelas"), compter(m.duvets, "duvet")].filter(Boolean), "Rien");
}

/* Les pages courtes : [adresse, titre, réponse actuelle, contenu]. Les blocs partagés avec le guide commencent par leur
   titre, déjà dans la barre du haut : slice(1). */
const PARTIES = [
  ["partage", "Ce que je partage", resumePartage, m => blocPartage(m).slice(1)],
  ["alimentation", "Alimentation", m => liste([...m.regimes, m.allergies && "Allergies : " + m.allergies].filter(Boolean), "Rien à signaler"), m => blocAlimentation(m).slice(1)],
  ["couchage", "Couchage", resumeCouchage, m => blocCouchage(m).slice(1)],
  ["photos", "Photos et vidéos", m => m.photo_ok !== false ? "D'accord" : "Pas d'accord", blocPhotos],
  ["roles", "Mes rôles", m => liste([...mesRoles(m, "libre"), ...mesRoles(m, "staff")].map(r => r.nom), "Aucun"), blocRoles],
];

const partie = adresse => PARTIES.find(([a]) => a === adresse);
export const titreFiche = adresse => partie(adresse)?.[1] || "";   // vide : Ma fiche elle-même

export function vueFiche(adresse) {
  const m = compte(app.moi);
  if (partie(adresse)) return partie(adresse)[3](m);
  const incomplete = !m.prenom || !m.telephone;

  return [
    tete(m),
    incomplete && el("section", { class: "carte bandeau" },
      el("p", {}, "Complète ta fiche : ton prénom et ton téléphone aident les autres à te joindre.")),

    blocIdentite(m),

    el("h2", {}, "Pour le séjour"),
    el("div", { class: "liste-groupee" }, PARTIES.map(([a, titre, resume]) =>
      el("a", { class: "ligne", href: "#fiche/" + a },
        el("span", { class: "ligne-texte" }, titre, el("span", { class: "doux petit" }, resume(m))), icone("chevron-droite")))),
    el("p", { class: "doux petit note" }, el("a", { href: "#reglages" }, "Thème, mode sombre et code"), " : dans Réglages."),
  ];
}

export function resumeFiche() {
  const m = compte(app.moi);
  return !m.prenom || !m.telephone ? "À compléter" : [m.prenom, m.pseudo && `« ${m.pseudo} »`].filter(Boolean).join(" ");
}
