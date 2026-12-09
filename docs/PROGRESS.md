# Avancement Botangi

Mise à jour : 9 décembre 2026.

## Projet local et GitHub

Le dossier des applications est B:\botangi\apps; la racine Git est B:\botangi, car .git s’y trouve. Le remote origin pointe vers AngeloElenga/botangi. Lors de la vérification, main local, origin/main et main sur GitHub étaient au commit 37b141256bd6ca67e8ef8d98c73ffe70f79ceba2.

Le dépôt est donc déjà relié à GitHub. Des fichiers locaux non suivis ne sont pas visibles sur GitHub avant publication.

## Missions

| Mission | État | Résumé |
| --- | --- | --- |
| 01 — Audit complet | Terminée | Cinq rapports créés dans docs/; aucune modification applicative. Une erreur factuelle de structure a été corrigée après vérification. |
| 02 — Documentation permanente | Terminée | README, AGENTS.md et documents de contexte, exigences, architecture, règles, données, API, décisions, feuille de route et avancement. À relire avec les représentants métier. |
| 03 — Organisation du monorepo | Terminée | .gitignore racine ajouté; apps/web standardisé sur npm et un seul lockfile. |
| 04 — Corrections du frontend | Partie technique terminée | npm ci rétablit les types Recharts; npm run typecheck passe; Next.js ne masque plus les erreurs de types. Les corrections dépendantes des règles métier sont différées. |
| 05 à 20 | À faire | Voir docs/ROADMAP.md; Mission 05 est la prochaine étape. |

## Mission 04 — périmètre effectué

Le travail frontend a été limité aux blocages techniques : reconstruction depuis package-lock.json, réactivation du contrôle TypeScript dans Next.js et ajout du script npm run typecheck. Le contrôle TypeScript passe. Les écrans et calculs métier sont inchangés; le build complet reste à faire.

## État technique résumé

L’audit a constaté un frontend Next.js avec des données de démonstration temporaires et un squelette Laravel sans API métier. La cible reste Laravel et MySQL. Résultats détaillés : docs/AUDIT_TECHNIQUE.md, docs/AUDIT_FONCTIONNEL.md, docs/AUDIT_SECURITE.md et docs/INVENTAIRE_API.md.

## Publication

La Mission 01 interdisait explicitement commit et push; ils n’ont pas été effectués. Les documents sont locaux et non suivis jusqu’à une étape de publication explicitement autorisée. Le push n’est pas une condition de création des documents.

## Suite

Relire docs/DECISIONS.md avec les parties prenantes, organiser le monorepo, puis finaliser les règles métier avant de figer le modèle de données et le contrat API.