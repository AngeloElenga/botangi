# Audit fonctionnel — Botangi

Date : 9 décembre 2026  
Périmètre : routes et composants suivis dans apps/web, adaptateurs sous features/ et lib/, types sous types/domain.ts, et routes/modèles Laravel dans apps/api.

## Lecture des statuts

- IMPLEMENTED : l’action et son chemin de code sont présents; cela ne garantit pas un stockage serveur.
- MOCK_ONLY : l’action utilise les données fictives locales et éphémères.
- PARTIAL : écran ou sous-flux présent, mais cycle métier, configuration ou persistance incomplet.
- MISSING : aucun écran ou service fonctionnel constaté pour le besoin visé.
- BROKEN : chemin démonstration ou API ne peut pas accomplir l’action annoncée selon le code constaté.
- NOT_VERIFIED : interaction non exercée dans un navigateur. L’audit a inspecté le code et les commandes, sans test manuel de chaque écran.

Les services passent par lib/api/run.ts. Si NEXT_PUBLIC_API_URL est vide, ils utilisent lib/demo/db.ts et les données de lib/demo/seed.ts. Ces changements sont locaux à la session navigateur, perdus au rechargement. Si une URL API est fournie, ils appellent Laravel; ce backend ne définit actuellement pas les endpoints attendus. Ainsi, aucun module métier n’est utilisable avec des données persistantes dans l’état audité.

## Inventaire des routes

| Route | Écrans, formulaires et actions constatés | État |
| --- | --- | --- |
| / | Redirection selon le contexte de session vers l’espace choisi. | PARTIAL |
| /login | Formulaire de connexion; sélection de comptes de démonstration visible en mode démo. | MOCK_ONLY |
| /forgot-password | Validation locale de l’adresse et confirmation d’envoi; le chemin démo ne contacte aucun service de messagerie. | MOCK_ONLY |
| /reset-password | Vérification locale du mot de passe et confirmation; en démo, aucune modification de compte. | MOCK_ONLY |
| /platform | Indicateurs organisations/établissements et activité issus des services de démonstration. | MOCK_ONLY |
| /platform/organizations | Liste et formulaire de création d’organisation. Pas de modification ni de désactivation constatée. | PARTIAL |
| /platform/schools | Liste, création, suspension et réactivation via SchoolsTable. | PARTIAL |
| /platform/subscriptions | Plans et abonnements, changement de plan depuis la ligne. | PARTIAL |
| /platform/billing | Factures et paiements Botangi, formulaire de saisie/imputation d’un paiement. Pas de passerelle de paiement constatée. | PARTIAL |
| /platform/roles | Catalogue de rôles/permissions et tableau des comptes en lecture seule; pas d’édition de rôles, de permissions ou d’état utilisateur. | PARTIAL |
| /platform/audit | Consultation du journal d’audit de démonstration; pas de journal serveur. | MOCK_ONLY |
| /organization | Tableau consolidé de l’organisation, notamment mesures par établissement. | MOCK_ONLY |
| /organization/schools | Liste et création d’établissements de l’organisation. | PARTIAL |
| /organization/users | Invitation locale d’un utilisateur, avec rôle et portée organisation/établissement. Pas d’envoi d’invitation, révocation ou modification de compte constatés. | PARTIAL |
| /organization/billing | Consultation des factures et paiements Botangi, sans saisie par l’organisation. | PARTIAL |
| /school | Indicateurs de l’établissement, présence et tendances alimentés par les données démo. | MOCK_ONLY |
| /school/students | Liste, filtres, recherche, pagination locale, export CSV et impression navigateur. | PARTIAL |
| /school/students/new | Inscription avec validation du formulaire, choix de classe/parent, création de liens, inscription et frais démo associés. | PARTIAL |
| /school/students/[id] | Détail, changement de classe et changement de statut depuis la fiche. | PARTIAL |
| /school/guardians | Annuaire de parents, liens vers les dossiers élèves et appel téléphonique. Pas de gestion indépendante du parent constatée. | PARTIAL |
| /school/classes | Liste des classes et mouvements d’inscription en lecture seule. Aucun formulaire de création de classe ou de réinscription n’a été trouvé. | PARTIAL |
| /school/attendance | Appel journalier des élèves, statistiques, alertes et examen des justifications. Données/actions démo seulement. | PARTIAL |
| /school/staff | Liste du personnel et pointage physique arrivée/départ/changement de statut. Pas de création/modification du dossier RH constatée. | PARTIAL |
| /school/teachers | Présence des enseignants aux séances planifiées; l’édition est désactivée pour les rôles de démonstration par un contrôle de permission absent du catalogue. | BROKEN |
| /school/pedagogy | Création d’évaluations, grille de notes, validation et bulletins calculés en démo. Règles de calcul explicitement illustratives. | PARTIAL |
| /school/finance | Frais scolaires, soldes, encaissement et annulation conservatrice de paiements dans la démo. | PARTIAL |
| /school/expenses | Création, soumission, approbation/rejet/annulation et paiement des dépenses dans la démo. | PARTIAL |
| /school/cash | Consultation mouvements, ouverture et clôture de caisse; les écritures sont en mémoire. | PARTIAL |
| /school/communication | Publication d’annonces et canaux affichés; l’envoi SMS/e-mail/WhatsApp est délégué au backend et n’est pas réalisé en démo. | PARTIAL |
| /school/reports | Synthèses et graphiques sur données locales; pas de génération de rapport serveur constatée. | MOCK_ONLY |
| /school/administration | Liste des utilisateurs ayant une portée vers l’établissement, en lecture seule. | PARTIAL |
| /school/settings | Informations établissement, périodes, cours et catégories de dépenses en lecture seule; aucun formulaire de mise à jour constaté. | PARTIAL |
| /parent | Synthèse des enfants liés au compte démo. | PARTIAL |
| /parent/children/[id] | Détail consultation : présences, paiements, charges, bulletins et annonces des enfants liés. | PARTIAL |

Tous les parcours de route métier sont NOT_VERIFIED en navigateur; leur classification décrit l’implémentation source et le mode de démonstration observé.

## Couverture du cahier des charges (EF-001 à EF-015)

| Exigence | État | Comparaison à l’implémentation |
| --- | --- | --- |
| EF-001 — Organisations | PARTIAL | Liste/création démo; le modèle ne définit pas de code métier et l’édition, le statut et l’historique de l’organisation ne sont pas gérés. |
| EF-002 — Établissements | PARTIAL | Liste, création et suspension plateforme; pas d’édition complète, de paramètres modifiables, d’année ou d’historique. Le directeur est un nom texte, pas une affectation à un compte. |
| EF-003 — Utilisateurs | PARTIAL | Connexion/logout démo et invitation locale; un formulaire n’attribue qu’un rôle/une portée, aucun cycle d’activation/révocation ni authentification serveur n’est livré. Le reset démo ne change pas le mot de passe. |
| EF-004 — Élèves | PARTIAL | Création, matricule démo, classe, statut et historique présents; réinscription dédiée et téléversement des documents absents. Le changement vers transfere inscrit un mouvement transfert_entrant. |
| EF-005 — Parents | PARTIAL | Liens globaux; le parent de démonstration a trois enfants dans deux organisations, ce qui couvre le scénario de fixture seulement. L’accès multi-organisation n’est pas appliqué/testé par serveur; notifications réelles absentes. |
| EF-006 — Pédagogie configurable | PARTIAL | Évaluations, notes et validation démo présentes; configuration CRUD des cycles, niveaux, options, barèmes, coefficients et règles absente. L’ITM ne reçoit pas de matières inventées dans la démo. |
| EF-007 — Bulletins | PARTIAL | Calcul démo et bouton d’impression navigateur présents; aucune version figée des règles/valeurs ni archive validée n’est conservée. |
| EF-008 — Présences | PARTIAL | Appel des élèves, présence physique du personnel, présence aux cours et justifications séparés en code; l’édition de présence aux cours est bloquée en démo par staff.presence manquante. |
| EF-009 — Personnel | PARTIAL | Données et affectations de démonstration visibles; création/édition du personnel, affectations enseignants et gestion de leurs accès ne sont pas administrables. |
| EF-010 — Recettes | PARTIAL | Frais, soldes et paiements partiels démo; un numéro de reçu est attribué, mais aucun reçu métier téléchargeable/imprimable n’est généré. Pas de remboursement. |
| EF-011 — Dépenses | PARTIAL | Workflow démo et paiements partiels présents; le formulaire de pièce jointe ne conserve que le nom du fichier, pas son contenu. Budget en lecture seule. |
| EF-012 — Caisse | PARTIAL | Ouverture, fermeture, entrée/sortie et canaux distincts dans le modèle; pas de création administrable de caisses ni de rapprochement banque/Mobile Money. |
| EF-013 — Abonnements | PARTIAL | Plans et abonnements par établissement, factures et paiement consolidé démo; l’allocation est automatique par échéance, pas explicitement choisie par l’utilisateur. |
| EF-014 — Rapports | PARTIAL | Tableaux de bord et agrégats existent; filtres demandés par année, période, classe, catégorie et statut ne sont pas disponibles uniformément, et aucun rapport n’est produit par API. |
| EF-015 — Audit | PARTIAL | Journal démo alimenté par plusieurs actions; pas de journal serveur persistant couvrant modifications, remboursements, permissions et paramètres. |

## Exigences non fonctionnelles

| Domaine | État | Constat |
| --- | --- | --- |
| Sécurité | BROKEN pour un usage métier réel | Authentification, permissions et isolement doivent être exécutés par Laravel; l’API n’existe pas. |
| Performance | PARTIAL | DataTable pagine localement; listes et filtres serveur, limites et chargement progressif API ne sont pas définis. |
| Ergonomie | IMPLEMENTED côté interface | Contrôles responsive, états d’attente/erreur/vide et confirmations partagés existent; les parcours métier restent en démo. |
| Maintenabilité | PARTIAL | Services/composants/type centralisés présents; contrats hypothétiques, erreurs TypeScript et racine monorepo ambiguë freinent la maintenance. |

## Critères de recette du pilote (cahier des charges, §6)

Aucun des scénarios ci-dessous n’a été exécuté comme recette d’acceptation. Les deux tests Laravel existants sont des exemples de démarrage, pas des tests métier.

| Scénario | État | Observation |
| --- | --- | --- |
| 1. Créer deux organisations indépendantes | NOT_VERIFIED | Création locale démo seulement; API absente. |
| 2. Créer quatre établissements dans l’organisation 1 et un dans l’organisation 2 | NOT_VERIFIED | Fixtures contiennent quatre établissements Kiese et un La Lumière; pas de test de création serveur. |
| 3. Créer un propriétaire par organisation | NOT_VERIFIED | Membres/rôles présents en seed; invitation n’est pas une invitation réelle. |
| 4. Vérifier que chaque propriétaire ne voit que ses établissements | NOT_VERIFIED | Filtrage démo; aucune policy/route Laravel pour le vérifier. |
| 5. Vérifier deux directeurs limités à leur établissement | NOT_VERIFIED | Le principe apparaît dans rôles démo; aucun test d’accès direct tenant. |
| 6. Associer un parent à deux enfants de deux organisations | NOT_VERIFIED | La fixture relie un parent à trois enfants, dont un dans une seconde organisation. |
| 7. Vérifier que ce parent ne voit aucun autre élève | NOT_VERIFIED | Filtrage guardianLinks démo; aucune vérification serveur. |
| 8. Enregistrer frais et paiement partiel | NOT_VERIFIED | Workflow démo présent, sans persistance API. |
| 9. Soumettre une dépense puis la payer partiellement | NOT_VERIFIED | Workflow simulé dans la base mémoire; aucun test métier Laravel. |
| 10. Distinguer espèces et Mobile Money | NOT_VERIFIED | Canaux définis en types/fixtures; scénario non exécuté contre une API. |
| 11. Abonnements séparés par établissement | NOT_VERIFIED | Modèle et fixtures par établissement présents; persistance absente. |
| 12. Allouer explicitement un paiement à plusieurs factures | NOT_VERIFIED | La démo répartit automatiquement selon échéance; le formulaire ne choisit pas d’allocation explicite. |
| 13. Garantir que les rapports ne mélangent pas les organisations | NOT_VERIFIED | Agrégation frontend démo; séparation serveur absente. |
| 14. Garantir l’historique des opérations financières validées | NOT_VERIFIED | Annulation avec statut dans la démo; historique serveur immuable et persistant absent. |

Le programme ITM reste limité aux quatre niveaux indiqués. Flutter est explicitement prévu en phase ultérieure. La paie complète, les prestataires de communication, la comptabilité générale et les intégrations particulières sont à spécifier avant engagement.
## Modules et services

| Domaine | Service et données | Actions observées / limites |
| --- | --- | --- |
| Authentification et espaces | lib/auth/auth-service.ts, auth-context.tsx, lib/demo/roles.ts | Session Sanctum annoncée comme hypothèse; mode démo choisit un utilisateur via sessionStorage. Préférences d’établissement et d’organisation conservées en localStorage. La protection des espaces et permissions est dans le client. |
| Tenancy et administration plateforme | features/tenancy/service.ts | Organisations, établissements, plans, abonnements, factures, paiements, rôles, utilisateurs, invitations, audit. Les actions démo sont simulées localement. Pas d’édition de plusieurs référentiels/utilisateurs. |
| Élèves et inscriptions | features/students/service.ts | Liste, fiche, création, changements de classe/statut, classes, sections, inscriptions, parents. Inscription et génération de matricule/frais sont des règles de démonstration non validées. Réinscription dédiée absente. |
| Présences | features/attendance/service.ts | Appel des élèves, présence physique du personnel, présence aux séances de cours, justifications, alertes et tendances. Les deux types de présence enseignant sont distincts dans les types et écrans. La saisie des séances est bloquée pour tous les rôles démo par la permission staff.presence manquante. |
| Pédagogie | features/pedagogy/service.ts | Évaluations, notes, validations et calcul de bulletin. L’algorithme de démonstration normalise les notes en pourcentage et fait des moyennes simples; coefficients et règles officielles restent à définir/configurer. |
| Finances scolaires | features/finance/service.ts | Frais, paiements, annulations, dépenses, caisses et mouvements. Les appels démo inscrivent un audit local et annulent le paiement sans effacement physique; toutes les sommes créées sont en USD. |
| Communication et espace parent | features/communication/service.ts, features/parent/service.ts | Annonces, notifications, enfants liés et consultation de leurs données. Aucun canal externe ni autorisation serveur n’est implémenté. |
| Recherche et navigation | components/layout/global-search.tsx, app-sidebar.tsx | Recherche rapide des élèves de l’établissement actif; changement de contexte d’établissement/organisation en préférence client; navigation filtrée par permission client. |

### Incohérence métier observée

Dans features/students/service.ts, le changement de statut vers transfere ajoute en démo une inscription de type transfert_entrant, avec une note indiquant « Transfert sortant ». Le libellé enregistré ne correspond donc pas à l’opération exécutée. Ce flux doit être clarifié avec le métier avant d’être repris dans l’API.
## Composants partagés

- components/ui/ fournit les contrôles shadcn/ui.
- components/tables/data-table.tsx gère tableaux, tri/recherche/export/impression côté client.
- components/tenancy/schools-table.tsx porte création et suspension/réactivation des établissements.
- components/tenancy/billing-view.tsx porte l’affichage des factures et paiements Botangi ainsi que l’enregistrement des paiements plateforme.
- components/common/states.tsx et confirm-dialog.tsx portent les états d’attente/erreur/confirmation.
- components/layout/app-shell.tsx rend les espaces et RequirePermission; ce sont des contrôles d’interface, non une autorisation serveur.

### Fonctions d’interface implémentées

| Fonction | État | Portée |
| --- | --- | --- |
| Recherche, tri, pagination locale, export CSV et impression des DataTable | IMPLEMENTED | Fonctionne dans components/tables/data-table.tsx sur les lignes déjà chargées dans le navigateur; ce n’est pas de la pagination serveur. |
| Changement de thème et navigation entre contextes disponibles | IMPLEMENTED | État de présentation/préférence navigateur; ne remplace pas l’autorisation ni le contrôle de tenant côté Laravel. |
## Fonctionnalités absentes ou incomplètes

| Fonction | État | Preuve / limite |
| --- | --- | --- |
| Backend API métier, persistance Laravel/MySQL et tests d’isolation tenant | MISSING | Laravel ne publie aucune route API Botangi et ne contient que le schéma de démarrage. |
| Création/édition de personnel et gestion complète des comptes | MISSING | Le personnel et les comptes d’établissement sont consultables; il n’y a pas de CRUD RH ni de désactivation/révocation de compte constatée. |
| Création/édition de classes, années, périodes, sections, matières et affectations | MISSING | Les référentiels pédagogiques sont lus depuis la démo; aucun écran d’administration ne les modifie. |
| Réinscription dédiée et transfert sortant | MISSING | Les mouvements sont consultables; pas de parcours dédié de réinscription/transfert sortant. Le flux de changement de statut transfere enregistre même un mouvement transfert_entrant. |
| Téléversement de documents/justificatifs et génération de reçus téléchargeables | MISSING | Les formulaires ne stockent qu’un nom de pièce jointe; le paiement ne produit qu’un numéro de reçu. |
| Allocation explicite des factures Botangi | MISSING | L’allocation de démonstration choisit automatiquement les factures par échéance; l’utilisateur ne sélectionne pas les factures. |
| Journalisation d’un éventuel remboursement | NOT_VERIFIED | Le cahier des charges cite le remboursement dans l’audit, mais aucun workflow de remboursement n’est spécifié ou implémenté. |
| Délibérations et règles officielles de bulletin | MISSING | Le bulletin démo est une moyenne illustrative; coefficients et règles configurables par établissement/année ne sont pas réalisés. |
| Envoi effectif de SMS, e-mail ou WhatsApp | MISSING | Les canaux apparaissent dans l’interface, mais l’envoi est délégué à une API inexistante. |
| Gestion éditable des budgets | MISSING | Les montants de catégorie sont affichés dans les paramètres; aucune action de configuration dédiée n’a été trouvée. |

| Déploiement pilote ou production | MISSING | Aucun pipeline ni configuration de déploiement n’a été trouvé dans la structure auditée. |
| Devise CDF dans les formulaires et opérations scolaires | PARTIAL | Le type Currency inclut CDF, mais les flux et données financières observés sont initialisés/libellés en USD. |

Le programme de l’ITM n’est pas rempli par la démo : seules les classes de la première à la quatrième humanité sont établies. Ne pas déduire des matières ou règles non confirmées.
## Actions sans effet réel ou risques de confusion

- Mot de passe oublié et réinitialisation affichent un résultat de succès en mode démo sans envoyer d’e-mail ni changer de mot de passe.
- Les mutations de démonstration sont perdues au rechargement complet.
- Les annonces ne sont pas envoyées aux fournisseurs de communication.
- Le sélecteur de plan, les invitations, les paiements et les validations pédagogiques ne modifient que la base démo en mémoire.
- Quand une URL API est configurée, les écrans appellent des endpoints qui n’existent pas dans Laravel et affichent des erreurs; aucun repli silencieux vers la démo n’est implémenté.

## Défaut confirmé

Dans app/school/teachers/page.tsx, l’édition dépend de can('staff.presence'). Cette permission n’est déclarée dans aucun rôle de lib/demo/roles.ts. Les rôles démo ont staff.view ou staff.manage, donc le changement d’état de présence au cours n’est pas proposé en mode démo. Ajouter une permission métier validée et vérifier le contrôle backend, sans assimiler cette présence à la présence physique.





