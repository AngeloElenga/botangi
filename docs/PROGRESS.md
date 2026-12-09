# Avancement Botangi

Mise à jour : 9 décembre 2026.

## Projet local et GitHub

Le dossier des applications est B:\botangi\apps; la racine Git est B:\botangi, car .git s’y trouve. Le remote origin pointe vers AngeloElenga/botangi. Le commit principal de la Mission 05 est présent dans la référence locale origin/main. Le complément de sources JICA est encore local, un commit devant cette référence; il n'a pas été poussé.

Le dépôt reste relié à GitHub. La référence locale origin/main contient le commit principal; le complément documentaire de cette session reste à publier par le propriétaire.

## Missions

| Mission | État | Résumé |
| --- | --- | --- |
| 01 — Audit complet | Terminée | Cinq rapports créés dans docs/; aucune modification applicative. Une erreur factuelle de structure a été corrigée après vérification. |
| 02 — Documentation permanente | Terminée | README, AGENTS.md et documents de contexte, exigences, architecture, règles, données, API, décisions, feuille de route et avancement. À relire avec les représentants métier. |
| 03 — Organisation du monorepo | Terminée | .gitignore racine ajouté; apps/web standardisé sur npm et un seul lockfile. |
| 04 — Corrections du frontend | Partie technique terminée | npm ci rétablit les types Recharts; npm run typecheck passe; Next.js ne masque plus les erreurs de types. Les corrections dépendantes des règles métier sont différées. |
| 05 — Finalisation des règles métier | En cours | Cadrage documentaire : filières configurables par établissement; cadre ITM provisoire; référentiels officiels, règles de cotation, délibérations et circuits financiers restent à valider. |
| 06 à 20 | À faire | Voir docs/ROADMAP.md. |

## Mission 04 — périmètre effectué

Le travail frontend a été limité aux blocages techniques : reconstruction depuis package-lock.json, réactivation du contrôle TypeScript dans Next.js et ajout du script npm run typecheck. Le contrôle TypeScript passe. Les écrans et calculs métier sont inchangés; le build complet reste à faire.

## État technique résumé

L’audit a constaté un frontend Next.js avec des données de démonstration temporaires et un squelette Laravel sans API métier. La cible reste Laravel et MySQL. Résultats détaillés : docs/AUDIT_TECHNIQUE.md, docs/AUDIT_FONCTIONNEL.md, docs/AUDIT_SECURITE.md et docs/INVENTAIRE_API.md.

## Publication

La référence locale origin/main contient le commit principal du cadrage Mission 05. L'ajout de sources effectué ensuite reste dans un commit local; aucun push n'a été effectué par l'agent, conformément à la demande.