# MCD et dictionnaire de données — Botangi

## Statut du document

**Mission 06 — première version conceptuelle à valider.** Ce document décrit les entités et relations métier, pas les tables SQL, migrations Laravel ou noms définitifs de colonnes. Il couvre tous les types d'établissements scolaires. Les règles confirmées sont séparées des choix encore ouverts dans [DECISIONS.md](DECISIONS.md).

Le cadre ITM A2 fourni constitue un profil pédagogique particulier. Les activités propres à ce parcours ne sont pas obligatoires pour les autres écoles. Le Groupe Scolaire Kiese pourrait utiliser Botangi tôt, mais aucun rôle de pilote n'est confirmé.

Les programmes, calendriers, bulletins et barèmes d'une école servent à renseigner sa configuration pendant l'inscription ou l'utilisation. Ils ne sont pas un prérequis pour concevoir le modèle commun de Botangi.

## Principes de modélisation

- **Organisation** : client SaaS pouvant regrouper plusieurs établissements.
- **Plateforme Botangi** : portée globale d'administration et de facturation Botangi; ce n'est pas une organisation cliente.
- **Établissement** : périmètre opérationnel des élèves, de la pédagogie et des finances scolaires. Chaque établissement appartient à une seule organisation.
- **Profil scolaire** : type d'école et statut administratif distincts du statut opérationnel de l'établissement et du statut d'abonnement Botangi. Les nomenclatures exactes restent à valider.
- **Configuration pédagogique** : propre à l'établissement et à l'année, avec cycles, niveaux, options, parcours/filières, cours et règles applicables. Les utilisateurs autorisés de l'école peuvent saisir et gérer ces structures localement; les rôles précis restent à définir. Aucune configuration n'est reprise automatiquement par une autre école et aucun catalogue Botangi obligatoire n'est imposé.
- **Compte utilisateur** : identité de connexion globale; ses rôles et affectations précisent sa portée plateforme, organisation ou établissement.
- **Finances** : écritures scolaires séparées de la facturation Botangi. Les taux scolaires sont propres à l'établissement; les taux Botangi sont de portée plateforme.
- **Élève** : dossier rattaché à un établissement dans cette version conceptuelle. Le partage ou rapprochement d'identité entre écoles n'est pas décidé et ne doit pas être automatique.

## Portée des données

| Portée | Données principales | Règle de rattachement |
| --- | --- | --- |
| Plateforme Botangi | Comptes d'administration globale, offres SaaS et taux de change des opérations Botangi. | Portée globale gérée par l'équipe Botangi. |
| Organisation cliente | Identité du client, établissements qu'il regroupe, affectations organisationnelles et paiements SaaS qu'il effectue. | Une organisation peut avoir plusieurs établissements; elle n'est pas le propriétaire direct des notes, frais ou taux scolaires. |
| Établissement scolaire | Profil/type, statut scolaire, personnels, élèves, inscriptions, finances scolaires, taux et configuration pédagogique. | Chaque dossier métier scolaire appartient à une seule école. Aucun accès entre organisations ou établissements par défaut. |
| Année scolaire | Périodes, offres pédagogiques, classes et inscriptions applicables à une période scolaire. | Rattachée à un établissement; la liste des périodes n'est pas fixe globalement. |
| Utilisateur global | Compte de connexion et identité de sécurité. | Les rôles et affectations limitent l'accès à la plateforme, à une organisation ou à un établissement. |
| Parent/responsable | Profil global éventuellement lié à un compte, avec associations explicites à des élèves. | Le profil global seul n'accorde aucun accès; chaque lien vers un élève doit être autorisé. |

Dans le vocabulaire du modèle, l'organisation est le client SaaS et frontière d'isolation entre clients; l'établissement est la frontière opérationnelle des données scolaires. Laravel doit vérifier les deux portées à chaque requête.

## Vue conceptuelle et cardinalités

Les diagrammes présentent les relations principales. Ils ne fixent ni les identifiants SQL, ni les listes fermées de types, statuts ou activités.

### Organisation, établissement et accès

```mermaid
erDiagram
    ORGANIZATION ||--o{ ESTABLISHMENT : regroupe
    ESTABLISHMENT ||--o{ ESTABLISHMENT_PROFILE : décrit
    ESTABLISHMENT ||--o{ SCHOOL_YEAR : organise
    SCHOOL_YEAR ||--o{ SCHOOL_PERIOD : contient
    USER ||--o{ USER_ORGANIZATION_ROLE : reçoit
    ORGANIZATION ||--o{ USER_ORGANIZATION_ROLE : définit_portée
    ROLE ||--o{ USER_ORGANIZATION_ROLE : attribué
    USER ||--o{ USER_ESTABLISHMENT_ROLE : reçoit
    ESTABLISHMENT ||--o{ USER_ESTABLISHMENT_ROLE : définit_portée
    ROLE ||--o{ USER_ESTABLISHMENT_ROLE : attribué
    USER ||--o{ USER_PLATFORM_ROLE : reçoit
    ROLE ||--o{ USER_PLATFORM_ROLE : attribué
    ROLE ||--o{ ROLE_PERMISSION : comprend
    PERMISSION ||--o{ ROLE_PERMISSION : incluse
    ESTABLISHMENT ||--o{ SUBSCRIPTION : souscrit
    PLATFORM ||--o{ USER_PLATFORM_ROLE : délimite
```

Une affectation peut viser une organisation ou un établissement. Les rôles d'administration Botangi ont une portée plateforme distincte. L'API déduit l'accès depuis le compte et ses affectations; un identifiant fourni par le navigateur ne donne aucun droit.

### Élèves, familles, personnel et pédagogie

```mermaid
erDiagram
    ESTABLISHMENT ||--o{ STUDENT_RECORD : tient
    STUDENT_RECORD ||--o{ ENROLLMENT : inscrit
    SCHOOL_YEAR ||--o{ ENROLLMENT : concerne
    CLASS_GROUP ||--o{ ENROLLMENT : accueille
    GUARDIAN_PROFILE ||--o{ GUARDIAN_STUDENT_LINK : lié
    STUDENT_RECORD ||--o{ GUARDIAN_STUDENT_LINK : lié
    USER o|--o| GUARDIAN_PROFILE : peut_associer
    ESTABLISHMENT ||--o{ STAFF_RECORD : emploie
    USER o|--o{ STAFF_RECORD : peut_associer
    ESTABLISHMENT ||--o{ EDUCATIONAL_OFFERING : configure
    SCHOOL_YEAR ||--o{ EDUCATIONAL_OFFERING : active
    CURRICULUM_EDITION o|--o{ EDUCATIONAL_OFFERING : référence
    EDUCATIONAL_OFFERING ||--|{ STRUCTURE_NODE : décrit
    STRUCTURE_NODE o|--o{ STRUCTURE_NODE : hierarchie
    STRUCTURE_NODE ||--o{ CLASS_GROUP : organise
    CLASS_GROUP ||--o{ COURSE_ASSIGNMENT : planifie
    COURSE ||--o{ COURSE_ASSIGNMENT : enseigne
    STAFF_RECORD ||--o{ TEACHING_ASSIGNMENT : affecté
    COURSE_ASSIGNMENT ||--o{ TEACHING_ASSIGNMENT : confie
    COURSE_ASSIGNMENT ||--o{ ASSESSMENT_RULE_VERSION : règle
    ASSESSMENT_RULE_VERSION ||--o{ ASSESSMENT : parametre
    ASSESSMENT ||--o{ GRADE : produit
    ENROLLMENT ||--o{ GRADE : reçoit
    ENROLLMENT ||--o{ REPORT_CARD : résume
    REPORT_CARD ||--o{ DELIBERATION : documente
```

Les structures sont configurables sans imposer le même enchaînement à toutes les écoles. Une `STRUCTURE_NODE` peut représenter, selon le profil retenu, un cycle, un niveau, une section, une option ou une filière. La classe et l'inscription restent liées à une année scolaire.

### Présences

```mermaid
erDiagram
    CLASS_GROUP ||--o{ LESSON_SESSION : planifie
    COURSE_ASSIGNMENT o|--o{ LESSON_SESSION : concerne
    LESSON_SESSION ||--o{ STUDENT_ATTENDANCE : relève
    ENROLLMENT ||--o{ STUDENT_ATTENDANCE : concerne
    STUDENT_ATTENDANCE ||--o{ ATTENDANCE_JUSTIFICATION : justifie
    STAFF_RECORD ||--o{ STAFF_ATTENDANCE : comporte
    ESTABLISHMENT ||--o{ STAFF_ATTENDANCE : porte
```

La présence d'un agent ou enseignant au travail est un fait distinct de sa présence à une séance pédagogique.

### Finances scolaires et conversions USD/CDF

```mermaid
erDiagram
    ESTABLISHMENT ||--o{ SCHOOL_FEE : définit
    SCHOOL_FEE ||--o{ STUDENT_CHARGE : génère
    ENROLLMENT ||--o{ STUDENT_CHARGE : doit
    STUDENT_CHARGE ||--o{ SCHOOL_PAYMENT_ALLOCATION : règle
    SCHOOL_PAYMENT ||--o{ SCHOOL_PAYMENT_ALLOCATION : repartit
    SCHOOL_PAYMENT ||--o{ SCHOOL_RECEIPT : justifie
    SCHOOL_PAYMENT ||--o| CONVERSION_SNAPSHOT : garde
    ESTABLISHMENT ||--o{ SCHOOL_EXCHANGE_RATE : gère
    SCHOOL_EXCHANGE_RATE ||--o{ CONVERSION_SNAPSHOT : source
    ESTABLISHMENT ||--o{ EXPENSE : enregistre
    EXPENSE ||--o{ EXPENSE_DISBURSEMENT : paie
    EXPENSE_DISBURSEMENT ||--o| CONVERSION_SNAPSHOT : garde
    ESTABLISHMENT ||--o{ SCHOOL_BUDGET : planifie
    ESTABLISHMENT ||--o{ CASH_ACCOUNT : détient
    CASH_ACCOUNT ||--o{ CASH_SESSION : ouvre
    CASH_SESSION ||--o{ CASH_MOVEMENT : enregistre
```

Une conversion snapshot est attachée au versement ou paiement qui l'a réellement utilisée. Chaque paiement partiel possède donc son propre montant réglé et, s'il est converti, son propre taux/date/portée. Un taux d'établissement n'est jamais hérité d'une autre école ni de son organisation.

Chaque `ConversionSnapshot` est lié à une seule écriture de règlement : un paiement scolaire, un versement de dépense ou un paiement de plateforme. Les taux eux-mêmes ne sont jamais partagés entre ces portées.

### Abonnements et finances de la plateforme Botangi

```mermaid
erDiagram
    SUBSCRIPTION_PLAN ||--o{ PLAN_VERSION : versionne
    ESTABLISHMENT ||--o{ SUBSCRIPTION : souscrit
    PLAN_VERSION ||--o{ SUBSCRIPTION : couvre
    SUBSCRIPTION ||--o{ SAAS_INVOICE : facture
    ORGANIZATION ||--o{ PLATFORM_PAYMENT : règle
    PLATFORM_PAYMENT ||--o{ INVOICE_ALLOCATION : repartit
    SAAS_INVOICE ||--o{ INVOICE_ALLOCATION : reçoit
    PLATFORM_PAYMENT ||--o| CONVERSION_SNAPSHOT : garde
    PLATFORM ||--o{ PLATFORM_EXCHANGE_RATE : gère
    PLATFORM_EXCHANGE_RATE ||--o{ CONVERSION_SNAPSHOT : source
```

Une facture Botangi ne constitue pas une recette scolaire. Un paiement de plateforme peut être réparti entre des factures; les factures réglées par une même opération doivent relever de portées compatibles, à confirmer lors du contrat financier.

## Cardinalités et liens importants

| Lien | Cardinalité conceptuelle | Contrainte à appliquer |
| --- | --- | --- |
| Organisation - Établissement | 1 organisation pour 0 à plusieurs établissements avant son activation; 1 établissement appartient à 1 organisation. | Vérifier que tous les liens descendants de l'établissement gardent la même organisation. |
| Établissement - Année scolaire | 1 établissement pour 0 à plusieurs années; 1 année appartient à 1 établissement. | Les périodes et configurations sont dans l'année de la même école. |
| Utilisateur - Rôle - Portée | Plusieurs rôles par utilisateur et plusieurs utilisateurs par rôle, avec affectation à une portée et une période de validité. | Les rôles plateforme, organisation et établissement sont distingués; les permissions sont calculées côté Laravel. |
| Établissement - Dossier élève | 1 établissement pour 0 à plusieurs dossiers élève. | Un dossier ne traverse pas une école automatiquement; transfert ou rapprochement est à valider. |
| Dossier élève - Inscription | 1 dossier pour 0 à plusieurs inscriptions au fil des années. | Chaque inscription référence une année et une classe de la même école. |
| Responsable - Élève | Plusieurs responsables par élève et plusieurs élèves par responsable. | Relation explicite et datée avec droits d'accès; ne pas déduire depuis le compte global. |
| Offre pédagogique - Structure - Classe | Une offre contient une ou plusieurs structures; une structure peut contenir une autre structure et organiser des classes. | L'arbre des structures dépend du profil scolaire; interdire les boucles et les liens entre écoles. |
| Classe - Cours affecté | Une classe peut avoir plusieurs cours affectés selon l'année. | Une affectation de cours pointe vers l'offre, l'année et le référentiel applicables. |
| Inscription - Évaluation | Une inscription peut recevoir plusieurs notes; une évaluation produit des notes pour plusieurs inscriptions. | La note référence la version de règles utilisée et l'inscription de la même classe/offre. |
| Paiement scolaire - Créance | Relation plusieurs-à-plusieurs au travers des allocations de paiement. | L'allocation conserve le montant et la devise affectés; paiement et créance restent dans le même établissement. |
| Dépense - Versement | Une dépense peut avoir zéro à plusieurs versements. | Chaque versement partiel garde son propre canal, devise, taux et justificatif si requis. |
| Établissement - Taux scolaire | Un établissement peut avoir plusieurs taux datés. | Un taux n'appartient qu'à une seule école; aucune reprise automatique du taux d'une organisation ou d'une autre école. |
| Établissement - Abonnement | Plusieurs abonnements historiques possibles; les règles d'unicité de l'abonnement actif restent à valider. | Chaque abonnement vise un seul établissement. |
| Paiement SaaS - Facture | Relation plusieurs-à-plusieurs via allocations explicites. | L'organisation payeuse, l'établissement facture et le taux plateforme doivent respecter les portées permises. |

## Dictionnaire conceptuel des données

Les propriétés ci-dessous indiquent les informations à prévoir, pas la définition finale des colonnes. Les listes de valeurs et règles d'unicité sont marquées ouvertes lorsqu'elles dépendent d'une validation métier.

| Domaine | Entité | Rôle et informations principales | Portée |
| --- | --- | --- | --- |
| Plateforme | `Organization` | Client SaaS, nom/code, coordonnées, état de la relation client. | Plateforme |
| Plateforme | `BotangiPlatform` | Portée singleton des opérations globales Botangi, distincte de toute organisation cliente. | Plateforme |
| Scolarité | `Establishment` | École rattachée à une organisation, identité, coordonnées et état d'exploitation. | Organisation |
| Scolarité | `EstablishmentProfile` | Type d'école, statut administratif/juridique et période de validité; valeurs contrôlées à définir. Séparé du statut opérationnel et de l'abonnement. | Établissement |
| SaaS | `SubscriptionPlan`, `PlanVersion` | Offre Botangi et version de ses caractéristiques et tarifs. | Plateforme |
| SaaS | `Subscription` | Souscription d'un établissement à une version de plan, dates et statut d'abonnement. | Établissement |
| SaaS | `SaaSInvoice`, `PlatformPayment`, `InvoiceAllocation` | Facture de souscription, règlement de plateforme et répartition explicite entre factures. | Plateforme / organisation payeuse |
| Accès | `User` | Compte global et données de connexion; aucun secret en clair. | Global |
| Accès | `Rôle`, `Permission`, `RolePermission` | Rôles, capacités et association entre eux. | Catalogue plateforme, portée à contrôler |
| Accès | `UserOrganizationRole`, `UserEstablishmentRole`, `UserPlatformRole` | Affectation datée d'un rôle à un utilisateur et à sa portée. | Organisation, établissement ou plateforme |
| Calendrier | `SchoolYear`, `SchoolPeriod` | Année scolaire d'un établissement et périodes qui la composent. | Établissement |
| Pédagogie | `EducationalOffering` | Offre/parcours activé par une école pour une année et, si applicable, une édition de référentiel. | Établissement + année |
| Pédagogie | `StructureNode` | Élément de structure (cycle, niveau, section, option, filière ou autre); hiérarchie et types exacts à valider. | Offre de l'établissement |
| Pédagogie | `CurriculumReference`, `CurriculumEdition` | Référentiel, autorité/source, édition/date et champ d'applicabilité. Une école doit sélectionner l'édition utilisée. | Référence choisie; portée partagée à valider |
| Pédagogie | `ClassGroup` | Groupe ou classe organisé dans une structure pendant une année. | Établissement + année |
| Pédagogie | `Course`, `CourseAssignment` | Matière/cours et son affectation à une classe, offre, année, périodes, code local et activité éventuelle. | Établissement + année |
| Pédagogie | `LearningActivityType` | Cours, pratique, intégration, stage ou autre activité si le profil l'utilise; nomenclature ouverte. | Offre de l'établissement |
| Pédagogie | `AssessmentRuleVersion` | Maxima, coefficients, périodes actives, formule et version applicable. | Cours/offre + année |
| Pédagogie | `Assessment`, `Grade` | Évaluation réalisée et résultat d'un élève inscrit; valeur, état absent/non évalué et commentaire selon règles à valider. | Inscription + offre |
| Pédagogie | `ReportCard`, `Deliberation` | Relevé/bulletin et décision scolaire; le résultat validé conserve la version des règles utilisée. | Élève + établissement + année/période |
| Élèves | `StudentRecord` | Dossier scolaire local, matricule et informations exigées. Unicité du matricule à décider. | Établissement |
| Élèves | `Enrollment` | Inscription/réinscription d'un dossier à une année et une classe/parcours, statut et dates. | Établissement + année |
| Famille | `GuardianProfile` | Profil global d'un parent ou responsable; lien facultatif à un compte utilisateur. | Global |
| Famille | `GuardianStudentLink` | Lien explicite et daté entre responsable et dossier élève, relation et droits d'accès validés. | Dossier de l'établissement |
| Personnel | `StaffRecord`, `TeachingAssignment` | Dossier de personnel local, fonction/affectation et liaison éventuelle au compte utilisateur; classe/cours/année pour l'affectation pédagogique. | Établissement |
| Présences | `LessonSession`, `StudentAttendance`, `StaffAttendance`, `AttendanceJustification` | Séance, relevé par inscription, présence du personnel séparée et justification documentée. | Établissement + année |
| Finances école | `SchoolFee`, `StudentCharge` | Frais défini par l'école et créance rattachée à un élève/inscription. | Établissement + année |
| Finances école | `SchoolPayment`, `SchoolPaymentAllocation`, `SchoolReceipt` | Encaissement scolaire, allocation à une ou plusieurs créances et reçu correspondant. | Établissement |
| Finances école | `Refund`, `FinancialCorrection` | Remboursement ou correction liée à l'écriture d'origine; historique conservé, suppression physique interdite pour les opérations validées. | Établissement |
| Finances école | `Expense`, `ExpenseDisbursement`, `SchoolBudget` | Demande/approbation de dépense, versements partiels distincts et budget. | Établissement + année/budget |
| Finances école | `CashAccount`, `CashSession`, `CashMovement` | Caisse, canal (espèces/banque/Mobile Money), session et mouvements/réconciliation. | Établissement |
| Change | `SchoolExchangeRate` | Taux USD/CDF saisi pour un seul établissement, avec sens, valeur, date d'effet, auteur et historique. | Établissement uniquement |
| Change | `PlatformExchangeRate` | Taux de portée plateforme saisi par un administrateur Botangi. | Plateforme uniquement |
| Change | `ConversionSnapshot` | Montants/devise dus et réglés, paire/sens, valeur/date du taux, portée et résultat enregistré pour une opération précise. | Versement ou paiement converti |
| Gouvernance | `AuditEvent` | Acteur, action, horodatage, résultat, ressource et portée plateforme/organisation/établissement; sans secret. | Portée de la ressource |
| Documents | `DocumentMetadata` | Type, propriétaire métier, identifiant de stockage protégé, date et droits; conservation à valider. | Portée de la ressource |

## Attributs conceptuels minimaux

Ces groupes d'attributs orientent le dictionnaire; ils ne constituent pas encore une liste de colonnes MySQL.

| Entité ou groupe | Informations conceptuelles à conserver |
| --- | --- |
| Organisation | Identifiant interne, nom légal/affiché, code client, coordonnées, état de la relation et dates utiles. L'unicité du code est à confirmer. |
| Établissement et profil | Organisation propriétaire, nom, code local, coordonnées, type scolaire, statut administratif, statut opérationnel et dates d'effet; ne pas confondre ces statuts avec l'abonnement. |
| Année et période | Établissement, libellé/code, dates de début/fin, statut, ordre des périodes et dates de clôture. Le nombre et les types de périodes sont configurables. |
| Compte, rôle et affectation | Identifiant utilisateur, identifiant de connexion, statut sécurité, rôle, portée visée, dates d'effet, acteur ayant attribué/révoqué et permissions applicables. Le mot de passe n'est conservé que sous forme de hachage géré par Laravel. |
| Offre et structure scolaire | Établissement, année, type d'offre, code/libellé, parent éventuel, ordre, dates d'effet et édition de référence retenue si applicable. |
| Référentiel et édition | Titre, organisme/source, édition/version, dates de publication et d'application, preuve/document et champ d'applicabilité. |
| Classe et cours affecté | Année, structure, code/libellé local, cours, activité, enseignant affecté et périodes actives. Les maxima et coefficients appartiennent à la configuration versionnée, pas au code frontend. |
| Règles, évaluation et note | Version de règles, période, maxima, coefficient, formule applicable, évaluation, inscription concernée, résultat et état (note, absent, non évalué) selon les décisions métier. |
| Bulletin et délibération | Élève/inscription, année/période, résultat publié, statut de validation, version des règles et traces des décisions. |
| Dossier élève et inscription | École, identité minimale nécessaire, matricule local proposé, année, classe/parcours, dates et statut. La portée d'unicité du matricule reste à trancher. |
| Responsable et lien familial | Profil de contact, compte utilisateur éventuel, élève lié, relation déclarée, autorisations, dates de validité et auteur de la vérification. |
| Personnel et affectation | École, fonction, dates d'engagement/affectation, statut, lien optionnel au compte utilisateur et affectations cours/classe/année. |
| Frais, créance et paiement scolaire | École, année, élève/inscription, montant et devise dus, échéance, statut, montant/devise règles, allocations et référence du reçu. |
| Dépense et versement | École, demandeur, catégorie, montant/devise autorisés, validations, montant/devise versé, date, canal et pièces liées. |
| Taux et conversion | Portée exclusive, devise de base et de cotation, sens, valeur, date d'effet, date de saisie, auteur et snapshot utilisé par chaque règlement converti. Précision, fuseau et arrondis restent à décider en Mission 05. |
| Abonnement Botangi | Établissement, version du plan, dates, statut, factures, paiement plateforme et allocation par facture. |
| Document et audit | Propriétaire et portée de la ressource, type, emplacement protégé, acteur, action, horodatage, résultats et trace de modification; durées de conservation à valider. |

## Règles d'intégrité et d'isolation à porter dans le modèle

1. Toute donnée scolaire doit appartenir à un établissement directement ou par une relation dont la portée est vérifiée côté serveur.
2. Un établissement appartient à une seule organisation; chaque lien entre organisation et établissement doit respecter cette relation.
3. Les données scolaires et financières ne sont jamais lues ou écrites hors des affectations de l'utilisateur. Les contrôles Laravel sont obligatoires même si le frontend masque les écrans.
4. Chaque taux à une portée exclusive (établissement ou plateforme); chaque conversion snapshot référence un taux de même portée. Pas de taux au niveau organisation et pas d'héritage entre établissements.
5. Un paiement ou versement partiel converti conserve son propre snapshot historique. Modifier un taux ne réévalue pas les écritures existantes.
6. Les finances scolaires et les abonnements Botangi restent des domaines distincts, même si une organisation peut régler plusieurs factures de souscription.
7. Les parents ne voient que les élèves liés explicitement à leur profil et autorisés; un compte global seul n'accorde aucun accès scolaire.
8. Les opérations financières validées sont corrigées par écriture traçable ou annulation conforme aux règles, pas par suppression physique.
9. Les options, types et statuts d'école, cycles, niveaux, périodes et méthodes d'évaluation ne doivent pas être figés avant validation des nomenclatures applicables.

## Paramètres configurables ou choix à traiter avant leur module

| Priorité | Point non décidé | Proposition de base pour le MCD | Validation requise |
| --- | --- | --- | --- |
| Paramétrage scolaire | Types d'écoles et statuts | Garder des classifications distinctes et extensibles; séparer type scolaire, statut administratif, statut opérationnel et statut d'abonnement. | Qui maintient ces valeurs et quelles valeurs sont utilisées dans la première version? |
| Paramétrage scolaire | Hiérarchie pédagogique | Représenter cycle, niveau, section, option, filière/parcours et classe sans imposer le même arbre à chaque école. | Les écoles peuvent-elles combiner plusieurs profils et quelle configuration peut être faite par l'école? |
| Paramétrage scolaire | Référentiels | Versionner chaque référence et demander à l'établissement de choisir l'édition applicable; aucune référence ne s'applique automatiquement à une autre école. | L'établissement peut-il choisir un référentiel local ou en saisir les informations? Un catalogue Botangi facultatif est-il utile, et qui confirme l'applicabilité de chaque édition? |
| Paramétrage scolaire | Identité élève et transferts | Dossier local à l'établissement par défaut; pas de fusion automatique entre écoles. | Faut-il pouvoir relier deux dossiers lors d'un transfert, avec quelles preuves et permissions? |
| Paramétrage scolaire | Matricule | Proposer une unicité locale à l'établissement. | Le matricule doit-il être unique par école, organisation ou nationalement? |
| Avant API | Inscriptions et historique | Conserver les inscriptions successives et mouvements plutôt que remplacer l'inscription précédente. | Une inscription active par élève/année? Comment gérer transfert, réinscription, redoublement et multi-parcours? |
| Avant API | Affectations multi-écoles | Compte global avec affectations datées à la plateforme, organisation ou école. | Quelles fonctions peuvent couvrir plusieurs organisations ou établissements, et qui les accorde? |
| Avant migrations | Calendrier pédagogique | Année et périodes configurées par établissement; les évaluations référencent leur période. | Nombre/noms des périodes, calendrier, fermeture et modifications après publication? |
| Avant migrations | Conservation et suppression | Historiser les opérations validées; protéger les documents et dossiers scolaires. | Durées et règles d'archivage/suppression pour les données non financières et les documents? |
| Avant contrat financier final | Paiement Botangi multi-factures | Paiement rattaché à l'organisation payeuse, allocations explicites vers les factures de ses établissements. | Autoriser uniquement les établissements d'une même organisation, ou d'autres cas? |

### Sujets métier encore ouverts de la Mission 05

La convention/sens du taux, sa date et son fuseau, la précision et les arrondis, le taux absent, les remboursements, la présentation des rapports, les clôtures de caisse et plusieurs règles d'abonnement restent à valider dans DECISIONS.md avant l'activation des fonctions financières concernées. Le modèle conserve les données nécessaires à ces choix sans les imposer au socle scolaire.

Ces choix ne nécessitent pas de documents scolaires pour finaliser le MCD conceptuel : ils sont représentés comme des paramètres locaux ou seront fixés avant le module qui en dépend. La Mission 06 reste centrée sur un modèle commun à tous les établissements; la Mission 07 définira les contrats API après cette validation.
