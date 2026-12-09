# Feuille de route Botangi

La réalisation se fait par lots. Les règles métier sont validées avant les écrans qui en dépendent.

## Phases

1. **Phase 1 — Cadrage et validation métier** : valider les profils d'établissements scolaires à prendre en charge, leurs cycles, statuts et options, puis leurs règles pédagogiques et financières. Inclure des entretiens avec directions, secrétaires/comptables et enseignants; traiter les exigences ITM comme un cas particulier parmi les autres.
2. Fondations SaaS : organisations, établissements, comptes, rôles, affectations, audit et isolation.
3. Socle scolaire : années, cycles, niveaux, classes, matières, personnel, élèves, inscriptions et responsables.
4. Pédagogie : évaluations, notes, calculs, bulletins, présences et rapports pédagogiques.
5. Finances : frais, paiements, reçus, dépenses, budgets, caisse, banque, Mobile Money et rapports.
6. SaaS : plans, abonnements par établissement, factures, paiements, allocations et échéances.
7. Communication : notifications, annonces, espace parent, tableaux consolidés, exports et impressions.
8. Pilote : tests de sécurité tenant, tests fonctionnels et de charge, recette, corrections et déploiement progressif.

## Missions

| No | Objectif | État |
| --- | --- | --- |
| 01 | Audit complet du projet | Terminée; rapports dans docs/. |
| 02 | Documentation permanente et AGENTS.md | Terminée; documents préparés pour revue. |
| 03 | Organisation du monorepo | Terminée : fichiers racine, règles Git et gestionnaire web clarifiés. |
| 04 | Corrections du frontend | Partie technique terminée : npm run typecheck passe et Next.js ne masque plus les erreurs TypeScript; écrans métier à corriger après validation des règles. |
| 05 | Finalisation des règles métier | En cours : règles applicables aux différents types d'établissements; structures pédagogiques configurables par école; valider les premiers profils retenus, le cas ITM si concerné, les cotations, délibérations et circuits financiers. |
| 06 | MCD et dictionnaire de données | À faire après validation des règles. |
| 07 | Contrats API définitifs | À faire après le modèle et les règles. |
| 08 | Initialisation Laravel et MySQL | À faire. |
| 09 | Authentification et architecture multi-tenant | À faire avant les modules métier. |
| 10 | Administration de la plateforme | À faire. |
| 11 | Administration des organisations | À faire. |
| 12 | Administration des établissements | À faire. |
| 13 | Élèves et personnel | À faire. |
| 14 | Gestion pédagogique | À faire après validation des règles de cotation. |
| 15 | Gestion des présences | À faire. |
| 16 | Gestion financière | À faire après validation des circuits. |
| 17 | Espace parent et communication | À faire. |
| 18 | Tests, sécurité et performances | À faire avant le pilote. |
| 19 | Déploiement pilote | À faire après recette. |
| 20 | Mise en production | À faire après validation du pilote. |

Un état « à faire » signifie que le résultat n’est pas encore implémenté. Voir docs/PROGRESS.md.