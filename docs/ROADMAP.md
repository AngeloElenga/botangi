# Feuille de route Botangi

La réalisation se fait par lots. Les règles métier sont validées avant les écrans qui en dépendent.

## Phases

1. **Phase 1 — Cadrage et validation métier** : valider les profils d'établissements scolaires à prendre en charge, leurs cycles, statuts et options, puis leurs règles pédagogiques et financières. Inclure des entretiens avec directions, secrétaires/comptables et enseignants; traiter les exigences ITM comme un cas particulier parmi les autres.
2. Fondations SaaS : inscription autonome, compte propriétaire, création d'organisation et d'établissement, rôles, affectations, audit et isolation.
3. Socle scolaire : années, cycles, niveaux, classes, matières, personnel, élèves, inscriptions et responsables.
4. Pédagogie : évaluations, notes, calculs, bulletins, présences et rapports pédagogiques.
5. Finances : frais, paiements, reçus, dépenses, budgets, caisse, banque, Mobile Money et rapports.
6. SaaS : plans, choix d'offre ou demande d'activation, abonnements par établissement, factures, paiements, allocations et échéances. L'équipe Botangi traite le SaaS sans configurer la pédagogie des clients.
7. Communication : notifications, annonces, espace parent, tableaux consolidés, exports et impressions.
8. Pilote : tests de sécurité tenant, tests fonctionnels et de charge, recette, corrections et déploiement progressif.

## Missions

| No | Objectif | État |
| --- | --- | --- |
| 01 | Audit complet du projet | Terminée; rapports dans docs/. |
| 02 | Documentation permanente et AGENTS.md | Terminée; documents préparés pour revue. |
| 03 | Organisation du monorepo | Terminée : fichiers racine, règles Git et gestionnaire web clarifiés. |
| 04 | Corrections du frontend | Partie technique terminée : npm run typecheck passe et Next.js ne masque plus les erreurs TypeScript; écrans métier à corriger après validation des règles. |
| 05 | Finalisation des règles métier | En cours : définir les règles communes et rendre les détails par école configurables; les documents et programmes propres à chaque établissement seront ajoutés lors de son paramétrage, sans bloquer le socle. |
| 06 | MCD et dictionnaire de données | En cours : modèle conceptuel commun à tous les établissements; types, structures, calendriers et règles restent configurables par école et année. |
| 07 | Contrats API définitifs | En cours : versionnement API amorcé; contrats des ressources métier à définir. |
| 08 | Initialisation Laravel et MySQL | En cours : Laravel Boost installé, API enregistrée, MySQL configuré et migrations de base appliquées dans botangi. |
| 09 | Inscription, authentification et architecture multi-tenant | En cours : terminer le parcours d'inscription client, l'affectation du premier administrateur d'organisation et l'isolation des accès. |
| 10 | Administration de la plateforme | À faire : gérer plans, demandes d'activation, facturation et statuts d'abonnement; ne pas saisir les réglages scolaires des clients. |
| 11 | Libre-service des organisations | À faire : permettre au propriétaire de gérer son organisation, ses établissements et les invitations/affectations de ses agents dans sa portée. |
| 12 | Paramétrage des établissements par le client | À faire : permettre aux utilisateurs autorisés de gérer le profil, les années et la structure pédagogique de leur établissement. |
| 13 | Élèves et personnel | À faire. |
| 14 | Gestion pédagogique | À faire après validation des règles de cotation. |
| 15 | Gestion des présences | À faire. |
| 16 | Gestion financière | À faire après validation des circuits. |
| 17 | Espace parent et communication | À faire. |
| 18 | Tests, sécurité et performances | À faire avant le pilote. |
| 19 | Déploiement pilote | À faire après recette. |
| 20 | Mise en production | À faire après validation du pilote. |

Un état « à faire » signifie que le résultat n’est pas encore implémenté. Les documents propres aux établissements seront ajoutés lors du paramétrage; ils ne bloquent pas le socle. Les règles financières détaillées doivent être confirmées avant l'activation des paiements. Voir docs/PROGRESS.md.
