# Cahier des charges fonctionnel — Botangi

## Objet et périmètre

Référence initiale pour la conception des données, le backend Laravel, le frontend, les validations et la recette. Le produit vise tous les types d'établissements scolaires en RDC. Les questions non validées ne sont pas transformées en règles par supposition.

Inclus en première version : SaaS multi-organisations et établissements, utilisateurs et rôles, élèves et inscriptions, parents multi-établissements, pédagogie configurable pour les différents types d'écoles, présences, personnel, recettes, dépenses, caisse, abonnements, rapports et tableaux de bord. Cycles, niveaux, options, filières, statuts et référentiels sont configurables selon les établissements. Le cadre ITM reçu est un cas particulier, pas une limite de produit. Flutter est ultérieur. Paie complète, comptabilité générale, prestataires de communication et intégrations particulières restent à spécifier.

## Exigences fonctionnelles

| Code | Exigence |
| --- | --- |
| EF-001 | Créer des organisations avec identifiant, nom, code métier, coordonnées, statut et date; une organisation peut posséder plusieurs établissements. |
| EF-002 | Créer et modifier un établissement, ses paramètres, son année scolaire, son directeur, son historique et son abonnement; un seul rattachement organisationnel. |
| EF-003 | Créer les comptes, connexion, déconnexion, réinitialisation, plusieurs rôles, affectations organisationnelles et scolaires, activation et désactivation. Comptes globaux, accès selon affectations. |
| EF-004 | Gérer élèves, informations personnelles, matricule, inscriptions, réinscriptions, classes, historique et documents. |
| EF-005 | Profil parent global, plusieurs enfants et établissements, informations autorisées et notifications. |
| EF-006 | Configurer pour chaque établissement et année les cycles, niveaux, sections, options, filières, classes, matières ou cours, périodes, barèmes, évaluations, coefficients et règles de calcul/délibération. Les utilisateurs autorisés peuvent adapter la structure à leur type et statut d'école, à leur offre pédagogique et aux référentiels adoptés. Les activités spécifiques (par exemple laboratoire, intégration ou stage) ne s'appliquent que lorsqu'elles existent dans le profil de l'établissement. Les paramètres d'une école ne deviennent pas automatiquement ceux d'une autre. |
| EF-007 | Préparer, calculer, valider, consulter, imprimer/exporter et archiver les bulletins; figer les règles et valeurs utilisées. |
| EF-008 | Gérer présences, absences, retards, justifications et statistiques; rendre accessibles aux parents autorisés. |
| EF-009 | Gérer les agents, fonctions, affectations des enseignants aux classes/matières et accès. |
| EF-010 | Définir les frais en USD ou CDF, les affecter aux élèves et enregistrer des paiements partiels ou totaux en USD ou CDF, y compris dans une devise différente du frais, avec application du taux daté de l'établissement, reçu, solde et historique. |
| EF-011 | Gérer dépenses et budgets en USD/CDF, justificatifs, soumission, approbation/rejet et versements partiels ou totaux; convertir lorsque la devise de paiement diffère, avec le taux daté de l'établissement et historique par versement. |
| EF-012 | Gérer caisses et sessions d'ouverture/fermeture; enregistrer chaque mouvement en USD ou CDF, distinguer espèces, banque et Mobile Money et rapprocher sans additionner directement des montants de devises différentes. |
| EF-013 | Gérer plans, abonnements, factures, paiements USD/CDF et allocations entre factures; appliquer le taux daté de la plateforme Botangi lorsque la devise réglée diffère de la facture. |
| EF-014 | Produire des rapports filtrables par organisation, établissement, année, période, classe, catégorie, statut et date; présenter les montants par devise ou afficher la devise et la base de taux de toute consolidation convertie. |
| EF-015 | Journaliser création, modification, validation, rejet, annulation, paiement, remboursement, changement de permission et paramètre important; exclure tous les secrets. |
| EF-016 | Dans tout flux financier, conserver montant et devise d'origine, montant et devise réglés, taux daté et portée appliqués en cas de conversion, résultat converti et trace d'audit; appliquer la même exigence aux reçus, remboursements, corrections et rapports. |
| EF-017 | Permettre aux utilisateurs autorisés de chaque établissement de saisir et consulter ses taux journaliers propres, sans héritage d’un autre établissement, et aux administrateurs Botangi de gérer les taux de la plateforme; contrôler la portée, la date et les modifications. |

## Règles non fonctionnelles

Sécurité tenant et permissions côté Laravel, validation des entrées, protection des documents, sessions sécurisées et journalisation. Pagination, filtres serveur, chargement progressif, requêtes optimisées et index. Interface responsive, navigation et erreurs compréhensibles, confirmations des opérations sensibles. Architecture modulaire, types explicites, composants réutilisables, services API séparés et règles centralisées.

## Scénarios initiaux de recette (organisation à confirmer)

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