"""Le point d'entrée de Groutte : app.py (socle) importe ce fichier, qui importe les modules de Groutte.

Chaque module se branche lui-même en décorant ses fonctions (@route, @compteur, @renommage...) ; ce qui touche au
socle (état, cartes, annonces, protections, vérifications) est réuni dans branchements.py. Un module qui n'est pas
importé ici n'existe pas pour le serveur.
"""
import argent  # noqa: F401  (routes /api/argent/...)
import branchements  # noqa: F401  (état, cartes, filtres d'annonce, protections, vérifications, GET /api/forum)
import competitions  # noqa: F401  (routes /api/tournois/tirage, valeur, match, sens, resultat, ajuster, jeu, equipe, duel)
import creances  # noqa: F401  (routes /api/creances/...)
import depenses  # noqa: F401  (routes /api/depenses/...)
import depot  # noqa: F401  (routes /api/depot/... : les dropbox photos, vidéos et fichiers du staff)
import echange  # noqa: F401  (routes /api/echange/... : exporter et charger la base)
import fiche  # noqa: F401  (route /api/paiement, champs de /api/profil)
import forum  # noqa: F401  (routes /api/forum/...)
import gite_salle  # noqa: F401  (routes /api/gite/...)
import horloge  # noqa: F401  (route /api/horloge, serveur local seulement)
import lieu  # noqa: F401  (en ligne ou serveur local de la salle, date des données)
import lits  # noqa: F401  (routes /api/lits/...)
import llm  # noqa: F401  (routes /api/llm/..., /api/depenses/lire)
import menu  # noqa: F401  (routes /api/menu/...)
import mes_comptes  # noqa: F401  (routes /api/comptes/...)
import nouveautes  # noqa: F401  (route /api/pings/effacer)
import presence  # noqa: F401  (routes /api/presence...)
import rediffusions  # noqa: F401  (route /api/rediffusions/match : les vidéos des matchs castés)
import reglages_compta  # noqa: F401  (routes /api/compta/...)
import relais  # noqa: F401  (routes /api/relais/..., /api/echange/relais : les téléphones portent la base du site à la salle)
import repartition  # noqa: F401  (routes /api/partage/..., ce qui se modifie sur le site ou en salle)
import repas  # noqa: F401  (route /api/repas)
import suivi  # noqa: F401  (routes /api/suivi/...)
import tournois  # noqa: F401  (route /api/tournois/inscription)
