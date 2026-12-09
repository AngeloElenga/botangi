# Avancement Botangi

Mise à jour : 9 décembre 2026.

## Projet local et GitHub

Le dossier des applications est B:\botangi\apps; la racine Git est B:\botangi, car .git s'y trouve. Le remote origin pointe vers AngeloElenga/botangi. Au début de cette mise à jour financière, main local et origin/main étaient synchronisés.

Le dépôt reste relié à GitHub. Les changements financiers de cette mise à jour sont committés localement; aucun push n'a été lancé par l'agent.

## Missions

| Mission | État | Résumé |
| --- | --- | --- |
| 01 — Audit complet | Terminée | Cinq rapports créés dans docs/; aucune modification applicative. Une erreur factuelle de structure a été corrigée après vérification. |
| 02 — Documentation permanente | Terminée | README, AGENTS.md et documents de contexte, exigences, architecture, règles, données, API, décisions, feuille de route et avancement. À relire avec les représentants métier. |
| 03 — Organisation du monorepo | Terminée | .gitignore racine ajouté; apps/web standardisé sur npm et un seul lockfile. |
| 04 — Corrections du frontend | Partie technique terminée | npm ci rétablit les types Recharts; npm run typecheck passe; Next.js ne masque plus les erreurs de types. Les corrections dépendantes des règles métier sont différées. |
| 05 — Finalisation des règles métier | En cours | Filières configurables par établissement; USD/CDF dans tous les flux avec taux par établissement pour les finances scolaires et par admin Botangi pour les opérations plateforme. Restent à préciser : cotation/réussite ITM, circuits financiers détaillés, arrondis, taux absent, remboursements et rapports convertis. |
| 06 à 20 | À faire | Voir docs/ROADMAP.md. |

## Mission 04 — périmètre effectué

Le travail frontend a été limité aux blocages techniques : reconstruction depuis package-lock.json, réactivation du contrôle TypeScript dans Next.js et ajout du script npm run typecheck. Le contrôle TypeScript passe. Les écrans et calculs métier sont inchangés; le build complet reste à faire.

## État technique résumé

L’audit a constaté un frontend Next.js avec des données de démonstration temporaires et un squelette Laravel sans API métier. La cible reste Laravel et MySQL. Résultats détaillés : docs/AUDIT_TECHNIQUE.md, docs/AUDIT_FONCTIONNEL.md, docs/AUDIT_SECURITE.md et docs/INVENTAIRE_API.md.

## Publication

Les règles financières USD/CDF de la Mission 05 sont enregistrées dans un commit local. Aucun push n'a été lancé par l'agent; le propriétaire pourra publier le commit.