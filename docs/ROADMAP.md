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
| 04 | Corrections du frontend | En cours : le contrôle TypeScript et les fondations sont en place; les corrections UX relevées restent à traiter. |
| 05 | Finalisation des règles métier | En cours : définir les règles communes et rendre les détails par école configurables; les documents et programmes propres à chaque établissement seront ajoutés lors de son paramétrage, sans bloquer le socle. |
| 06 | MCD et dictionnaire de données | En cours : modèle conceptuel commun à tous les établissements; types, structures, calendriers et règles restent configurables par école et année. |
| 07 | Contrats API définitifs | En cours : versionnement API amorcé; contrats des ressources métier à définir. |
| 08 | Initialisation Laravel et MySQL | En cours : Laravel Boost installé, API enregistrée, MySQL configuré et migrations de base appliquées dans botangi. |
| 09 | Inscription, authentification et architecture multi-tenant | Socle en place : comptes, sessions, invitations et contrôles de portée; continuer les scénarios de sécurité et de première connexion. |
| 10 | Administration de la plateforme | En cours : plans, abonnements par établissement, taux plateforme et paiement d'abonnement factice/CinetPay existent; les compteurs de base du tableau plateforme sont maintenant servis par Laravel. La facturation complète reste à terminer. |
| 11 | Libre-service des organisations | Socle en place : organisation, établissements, utilisateurs et invitations sont gérables côté client; finir les écrans et scénarios de rôles/permissions. |
| 12 | Paramétrage des établissements par le client | En cours : profils, années, structure et options configurables; finaliser les parcours et éviter la configuration manuelle répétitive. |
| 13 | Élèves et personnel | Opérations de base en place (inscription, modification, affectation, fonctions); l'import Excel est câblé, l'installation de la bibliothèque et sa validation restent à terminer. |
| 14 | Gestion pédagogique | En cours : cours, évaluations, notes et configuration de calcul sont présents; terminer la validation et la génération/impression des bulletins définitifs. |
| 15 | Gestion des présences | Socle en place pour élèves, personnel, justifications et tendances; vérifier les scénarios de clôture et la cohérence des tableaux de bord. |
| 16 | Gestion financière | En cours : frais, paiements en caisse, reçus, dépenses, budgets et clôtures existent; paiement Mobile Money parent, reversements aux écoles et rapprochement fournisseur restent à terminer. |
| 17 | Espace parent et communication | Portail parent et communiqués intégrés en place; parcours de paiement en ligne et envoi SMS réel, e-mail et WhatsApp restent à ajouter. |
| 18 | Tests, sécurité et performances | En cours en continu : tests fonctionnels présents; compléter les imports, paiements Mobile Money, permissions et vérifications multi-tenant avant pilote. |
| 19 | Déploiement pilote | À faire après recette. |
| 20 | Mise en production | À faire après validation du pilote. |

Les états « en cours » signalent qu'un socle existe mais que le parcours n'est pas encore complet. Le prochain lot prioritaire est : appliquer et vérifier la migration des permissions de tableaux de bord, terminer l'installation/validation de PhpSpreadsheet, puis livrer le paiement parent avec collecte Botangi par défaut et compte marchand direct en option. Les reversements, frais et remboursements en production dépendent de l'accord du fournisseur. Voir docs/PROGRESS.md et docs/DECISIONS.md.
