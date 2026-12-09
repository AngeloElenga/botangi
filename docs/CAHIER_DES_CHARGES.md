# Cahier des charges fonctionnel — Botangi

## Objet et périmètre

Référence initiale pour la conception des données, le backend Laravel, le frontend, les tests et la recette pilote. Les questions non validées ne sont pas transformées en règles par supposition.

Inclus en première version : SaaS multi-organisations et établissements, utilisateurs et rôles, élèves et inscriptions, parents multi-établissements, pédagogie configurable, niveaux connus de l’ITM, présences, personnel, recettes, dépenses, caisse, espèces et Mobile Money, abonnements par établissement, rapports et tableaux de bord. Flutter est ultérieur. Paie complète, comptabilité générale, prestataires de communication et intégrations particulières restent à spécifier.

## Exigences fonctionnelles

| Code | Exigence |
| --- | --- |
| EF-001 | Créer des organisations avec identifiant, nom, code métier, coordonnées, statut et date; une organisation peut posséder plusieurs établissements. |
| EF-002 | Créer et modifier un établissement, ses paramètres, son année scolaire, son directeur, son historique et son abonnement; un seul rattachement organisationnel. |
| EF-003 | Créer les comptes, connexion, déconnexion, réinitialisation, plusieurs rôles, affectations organisationnelles et scolaires, activation et désactivation. Comptes globaux, accès selon affectations. |
| EF-004 | Gérer élèves, informations personnelles, matricule, inscriptions, réinscriptions, classes, historique et documents. |
| EF-005 | Profil parent global, plusieurs enfants et établissements, informations autorisées et notifications. |
| EF-006 | Configurer années, périodes, cycles, niveaux, sections, options, classes, matières, barèmes, évaluations, coefficients et règles de calcul/délibération; encoder, calculer, valider et consulter les résultats. Pour le module ITM, les utilisateurs autorisés de chaque établissement peuvent créer et gérer les filières enseignées. Les éditions de référentiel, cours, pratiques de laboratoire, intégrations, stages, périodes actives et maxima sont configurables. |
| EF-007 | Préparer, calculer, valider, consulter, imprimer/exporter et archiver les bulletins; figer les règles et valeurs utilisées. |
| EF-008 | Gérer présences, absences, retards, justifications et statistiques; rendre accessibles aux parents autorisés. |
| EF-009 | Gérer les agents, fonctions, affectations des enseignants aux classes/matières et accès. |
| EF-010 | Définir frais, les affecter aux élèves, enregistrer paiements partiels ou totaux, produire reçus, suivre soldes et historiques. |
| EF-011 | Définir catégories, dépenses, justificatifs, soumission, approbation/rejet, paiement partiel/total, budgets et rapports. Catégorie et dépense appartiennent au même établissement. |
| EF-012 | Créer caisses, ouvrir/fermer sessions, enregistrer entrées/sorties, distinguer espèces, banque et Mobile Money, consulter et rapprocher les mouvements. |
| EF-013 | Définir plans, abonner chaque établissement, facturer, répartir un règlement entre plusieurs factures et suivre échéances/statuts. |
| EF-014 | Rapports filtrables par organisation, établissement, année, période, classe, catégorie, statut et date, avec accès contrôlé. |
| EF-015 | Journaliser création, modification, validation, rejet, annulation, paiement, remboursement, changement de permission et paramètre important; exclure tous les secrets. |

## Règles non fonctionnelles

Sécurité tenant et permissions côté Laravel, validation des entrées, protection des documents, sessions sécurisées et journalisation. Pagination, filtres serveur, chargement progressif, requêtes optimisées et index. Interface responsive, navigation et erreurs compréhensibles, confirmations des opérations sensibles. Architecture modulaire, types explicites, composants réutilisables, services API séparés et règles centralisées.

## Recette du pilote

1. Créer deux organisations; créer quatre établissements dans la première et un dans la seconde.
2. Créer un propriétaire par organisation et vérifier la portée de chacun.
3. Créer deux directeurs et vérifier l’isolation de leurs établissements.
4. Associer un parent à deux enfants de deux organisations; vérifier qu’il ne voit aucun autre élève.
5. Enregistrer frais et paiement partiel.
6. Soumettre une dépense, l’approuver puis la payer partiellement.
7. Vérifier la séparation espèces/Mobile Money.
8. Créer des abonnements séparés et répartir explicitement un paiement sur plusieurs factures.
9. Vérifier qu’un rapport consolidé ne mélange pas les organisations.
10. Vérifier que les opérations financières validées restent dans l’historique.

La présence de ces scénarios dans ce document ne signifie pas qu’ils ont été exécutés ni acceptés.