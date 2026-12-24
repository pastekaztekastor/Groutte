import { app, el, icone } from "./commun.js";
import { resumeNotifications } from "./notifs.js";
import { estInstallee } from "./installation.js";
import { resumeFiche } from "./fiche.js";
import { resumeRembourser } from "./rembourser.js";
import { nonLus } from "./pings.js";
import { aLaSalle } from "./lieu.js";

/* #reglages : Réglages et aide, tout ce qui se règle une fois, une ligne par page. */

const ligne = (lien, nomIcone, titre, resume) => el("a", { class: "ligne entree", href: lien },
  el("span", { class: "tuile" }, icone(nomIcone)),
  el("span", { class: "ligne-texte" }, titre, el("span", { class: "doux petit" }, resume)), icone("chevron-droite"));

export function vueAide() {
  return [
    el("h2", {}, "Moi"),
    el("div", { class: "liste-groupee groupe-compte" },
      ligne("#fiche", "fa-fiche", "Ma fiche", resumeFiche()),
      ligne("#rembourser", "fa-rembourser", "Comment on me paie", resumeRembourser())),
    el("h2", {}, "L'appli"),
    el("div", { class: "liste-groupee groupe-compte" },
      ligne("#notifications", "fa-cloche", "Notifications", resumeNotifications()),
      ligne("#pings", "fa-pings", "Quoi de neuf", nonLus() ? `${nonLus()} à lire` : "Tout est lu"),
      !estInstallee() && ligne("#appli", "fa-installer", "Installer l'appli", "Icône, plein écran, notifications"),
      ligne("#reglages/apparence", "fa-cadenas", "Apparence et code", "Thème, mode sombre, code")),
    el("h2", {}, "Besoin d'aide ?"),
    el("div", { class: "liste-groupee groupe-1" },
      ligne("#faq", "fa-aide", "Questions fréquentes", "Qui paie quoi, comment ça marche"),
      ligne("#contact", "fa-contact", "Contacter le staff", app.etat.discord_gestion && !aLaSalle() ? "Discord, téléphone" : "Par téléphone")),
  ];
}
