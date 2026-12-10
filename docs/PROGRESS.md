# Avancement Botangi

Mise à jour : 10 décembre 2026.

## Projet local et GitHub

Le dossier des applications est B:\botangi\apps; la racine Git est B:\botangi. Au contrôle local du 10 décembre 2026, main et origin/main étaient synchronisées avant les modifications actuelles.

Le dépôt reste relié à GitHub. La fiche de validation de la Mission 05 est déjà présente dans l'historique. Les changements actuels sont commités localement; aucun push n'a été lancé.

## Missions

| Mission | État | Résumé |
| --- | --- | --- |
| 01 — Audit complet | Terminée | Cinq rapports créés dans docs/; aucune modification applicative. Une erreur factuelle de structure a été corrigée après vérification. |
| 02 — Documentation permanente | Terminée | README, AGENTS.md et documents de contexte, exigences, architecture, règles, données, API, décisions, feuille de route et avancement. À relire avec les représentants métier. |
| 03 — Organisation du monorepo | Terminée | .gitignore racine ajouté; apps/web standardisé sur npm et un seul lockfile. |
| 04 — Corrections du frontend | Partie technique terminée | npm ci rétablit les types Recharts; npm run typecheck passe; Next.js ne masque plus les erreurs de types. Les corrections dépendantes des règles métier sont différées. |
| 05 — Finalisation des règles métier | En cours | Les règles communes sont documentées; les programmes, calendriers et barèmes propres aux écoles seront saisis lors de leur paramétrage et ne bloquent pas la construction du socle. Les règles financières encore ouvertes devront être fixées avant l'activation des paiements concernés. |
| 06 | MCD et dictionnaire de données | En cours : MCD générique pour tous les établissements; structures et règles par école/année. Les migrations initiales organisation, établissement et profil sont créées et appliquées à la base locale botangi. |
| 07 | Contrats API | En cours : API versionnée et route technique de santé créées; les contrats des ressources métier restent à définir. |
| 08 | Initialisation Laravel et MySQL | En cours : Laravel Boost installé, MySQL choisi comme référence et routes API enregistrées. apps/api/.env est configuré localement pour MySQL; les migrations Laravel et la fondation sont appliquées à botangi. |
| 09 | Authentification et architecture multi-tenant | En cours : session Sanctum, comptes actifs, rôles/permissions et premiers contrôles d'accès implémentés; affectations et isolation par ressource restent à compléter. |
| 10 à 20 | À faire | Voir docs/ROADMAP.md. |

## Priorité actuelle : Missions 05 et 06

Les documents scolaires ne sont pas un préalable au développement. Le modèle commun reste configurable; chaque établissement saisira ses programmes, périodes et barèmes lors de son paramétrage. Les choix de conversion seront confirmés avant l'activation du module financier.

**Mission 05 :** poursuivre la définition des règles communes et prévoir les paramètres propres aux écoles. Les documents scolaires pourront être ajoutés au moment du paramétrage; ils ne sont pas un préalable au développement. Valider les détails de conversion avant d'activer les paiements multi-devises.

**Mission 06 :** le MCD générique couvre les organisations, établissements, profils scolaires, pédagogie, élèves, finances et SaaS. Les migrations de la fondation organisation/établissement/profil sont appliquées à la base locale botangi.

## Mission 04 — périmètre effectué

Le travail frontend a été limité aux blocages techniques : reconstruction depuis package-lock.json, réactivation du contrôle TypeScript dans Next.js et ajout du script npm run typecheck. Le contrôle TypeScript passe. Les écrans et calculs métier sont inchangés; le build complet reste à faire.

## État technique résumé

L’audit a constaté un frontend Next.js avec des données de démonstration temporaires et un squelette Laravel sans API métier. La cible reste Laravel et MySQL. Résultats détaillés : docs/AUDIT_TECHNIQUE.md, docs/AUDIT_FONCTIONNEL.md, docs/AUDIT_SECURITE.md et docs/INVENTAIRE_API.md.

## Publication

La fiche de validation de la Mission 05 est enregistrée dans l'historique Git. Les modifications applicatives et documentaires de ce lot sont commités localement; le push reste à faire par le propriétaire.