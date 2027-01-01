# Journal des décisions et questions ouvertes

## Contraintes confirmées

| Sujet | Référence fournie |
| --- | --- |
| Produit | SaaS scolaire indépendant d’un établissement. |
| Organisation candidate | Le Groupe Scolaire Kiese pourrait être parmi les premiers utilisateurs de Botangi; son rôle et sa date d'entrée restent à confirmer. |
| Backend et données | Laravel REST API, MySQL cible; Laravel source unique de vérité. |
| Web | Next.js, TypeScript, React, Tailwind CSS, shadcn/ui. |
| Mobile | Flutter dans une phase ultérieure. |
| Accès | Isolation tenant côté Laravel; comptes globaux avec affectations. |
| Finances | Finances scolaires, dépenses et abonnements Botangi restent séparés; USD/CDF dans tous les flux, taux scolaire par établissement et taux plateforme par admin Botangi. |
| Périmètre scolaire | Botangi vise tous les types d'établissements scolaires abonnés. Les types, statuts, cycles, niveaux, options et offres pédagogiques doivent pouvoir varier. Le cadre ITM fourni est un cas particulier et non le modèle unique. |
| Abonnements | Facturation par établissement. |

## Décision du propriétaire — inscription libre-service et responsabilités

Les clients doivent pouvoir ouvrir leur compte, créer leur organisation et enregistrer leurs établissements sans demander à l'équipe Botangi de saisir les données scolaires. Le premier compte client reçoit un rôle d'administration limité à son organisation. Les utilisateurs autorisés de cette organisation gèrent ensuite profils scolaires, années, structures pédagogiques et rôles de leurs agents. L'équipe Botangi gère les plans, demandes d'activation et abonnements de la plateforme.

Le client pourra choisir une offre ou soumettre une demande d'activation. Le parcours détaillé (essai éventuel, justificatifs, validation par Botangi, paiement en ligne ou manuel et accès avant activation) reste à définir avant l'implémentation du paiement SaaS.

### Recommandation de parcours à valider

Séparer la création du compte du choix commercial : proposer « Établissement indépendant » ou « Organisation / groupe », puis créer le compte de son responsable. Pour un établissement indépendant, Botangi peut créer automatiquement l'organisation technique nécessaire en arrière-plan; un groupe peut créer son organisation et ajouter plusieurs établissements. Le responsable choisit ensuite un plan par établissement ou demande à être recontacté pour l'activation. Après inscription, il configure lui-même le profil, l'année, la structure et ses agents. Tant qu'aucun prestataire de paiement n'est choisi, le parcours peut enregistrer une demande sans prétendre avoir encaissé ou activé un abonnement.

## Décision technique — gestionnaire du frontend web

Le propriétaire a choisi npm. apps/web/package.json déclare npm@11.6.2; package-lock.json est le lockfile de référence. pnpm-lock.yaml et pnpm-workspace.yaml ont été retirés. Laravel continue d’utiliser Composer dans apps/api.

## Décision confirmée — USD/CDF et taux de change

Décision du propriétaire : toutes les opérations financières de Botangi prennent en charge USD et CDF. Un parent peut régler une charge ou un frais dans une devise différente de celle de son montant affiché; le système convertit avec le taux daté applicable. Cette règle s'étend aux dépenses, versements partiels, caisse, banque, Mobile Money, abonnements, factures, paiements, remboursements et rapports.

Les opérations scolaires utilisent uniquement le taux daté géré par leur établissement; aucun taux ne vient automatiquement d’un autre établissement, même s’ils partagent la même organisation. Les opérations financières de la plateforme Botangi, notamment les abonnements, utilisent le taux daté géré par l’équipe d’administration Botangi. Chaque opération convertie conserve les montants et devises initiaux et réglés, la valeur et la date du taux, sa portée, le montant converti et sa trace d’audit. Les changements de taux ne réévaluent pas les écritures passées.

## Cas particulier ITM A2 — éléments reçus et preuves à obtenir

Le propriétaire a transmis un cadre A2 de quatre années, des catégories d'activités pédagogiques et une ossature de cotation semestrielle. Ces informations concernent les établissements qui utilisent le parcours ITM correspondant; elles n'imposent ni le même programme aux autres écoles ni un catalogue unique aux ITM.

La recherche a trouvé le portail [Documents publics DESS](https://dess-minsante-rdc.org/documents/publiques/), mais les documents eux-mêmes n’étaient pas accessibles dans le contenu chargé. Le document [MINESU sur le domaine des sciences de la santé](https://www.minesu.gouv.cd/images/Domaine_de_Sciences_de_la_Sant%C3%A9.pdf#page=10) décrit des cursus supérieurs/LMD; il ne valide pas le programme ITM A2.

Un rapport JICA d'octobre 2012 décrit l'A2 des ITM comme quatre années après dix années d'enseignement de base, sous la tutelle du ministère de la Santé. Un rapport final PADRHS3 d'octobre 2023 confirme que l'approche par compétences a été soutenue pour les filières infirmière et accoucheuse du secondaire et montre un référentiel infirmier, édition 2022. Ces sources concernent certains parcours ITM; elles ne définissent pas les programmes des autres établissements scolaires : [rapport JICA 2012](https://openjicareport.jica.go.jp/pdf/12085023.pdf#page=38), [rapport JICA PADRHS3 2023](https://openjicareport.jica.go.jp/pdf/1000051522.pdf#page=493).

Le rapport PADRHS3 d'octobre 2023 signale, dans ses constats au Kongo Central, un manque de critères de délibération pour les filières autres que l'accoucheuse, des référentiels non actualisés et un mauvais usage des grilles de stage. C'est un constat de terrain, pas une règle générale; il renforce la nécessité de vérifier les documents adoptés par l'établissement ITM concerné : [constats JICA/PADRH3 au Kongo Central](https://openjicareport.jica.go.jp/pdf/1000051522.pdf#page=413).

À obtenir pour la première validation pédagogique : sélectionner un établissement et préciser son type, statut, cycles, niveaux, options ou filières, année et référentiel; recueillir la planification, les bulletins ou relevés, les barèmes et les textes applicables. Kiese pourrait être le premier utilisateur ou organisation, mais ce choix reste à confirmer. Les règles d'un établissement ne sont réutilisées ailleurs qu'après confirmation de leur applicabilité.
Décision enregistrée : chaque établissement scolaire peut configurer les structures et offres pédagogiques qui s'appliquent à son profil; ses utilisateurs autorisés peuvent notamment saisir les filières et options locales. Aucun catalogue commun obligatoire n'est imposé. Un éventuel catalogue Botangi facultatif et les permissions précises restent à définir. Les paramètres propres à un type d'école, notamment à l'ITM, ne sont repris que lorsqu'ils correspondent au parcours de l'établissement et à ses documents.

## Questions à valider

| Sujet | Décision attendue | Étape |
| --- | --- | --- |
| Permissions | Matrice par rôle, action et portée, incluant la gestion des taux par établissement et par plateforme. | Missions 09 à 12 |
| Affectations | Multiplicité, dates d’effet et délégations | Mission 09 |
| Gestion des structures pédagogiques | Définir quels rôles peuvent créer, modifier ou désactiver les cycles, niveaux, options, filières et référentiels de leur établissement. | Missions 09, 11 et 12 |
| Périmètre pédagogique | Définir les catégories, statuts et structures scolaires à prendre en charge, puis choisir les premiers établissements et parcours à valider; l'organisation initiale reste à confirmer. | Mission 05 |
| MCD scolaire | Définir la hiérarchie des cycles, niveaux, options, parcours et classes, et confirmer si une école peut combiner plusieurs profils. | Mission 06 |
| Types et statuts | Fixer qui maintient les nomenclatures des types d'école, statuts administratifs et statuts d'activité; les distinguer du statut d'abonnement. | Mission 06 |
| Référentiels | L'école peut saisir et choisir ses références pédagogiques locales. Décider si Botangi fournit aussi un catalogue facultatif et qui confirme l'applicabilité des éditions. | Mission 06 |
| Identité élève | Confirmer si un dossier élève reste local à une école ou peut être relié entre écoles; définir transferts, doublons et confidentialité. | Missions 06 et 13 |
| Matricule | Définir l'unicité du matricule et sa portée (établissement, organisation ou autre). | Mission 06 |
| Rétention des données | Définir l'archivage, la suppression logique et les durées de conservation des dossiers et documents. | Missions 06 et 18 |
| Paiement SaaS multi-factures | Confirmer la portée autorisée lorsqu'un paiement Botangi est réparti entre abonnements de plusieurs établissements. | Missions 05, 06 et 10 |
| Calendrier | Année, périodes, clôtures et réinscriptions | Missions 05 et 13 |
| Cotation | Valider P1/P2/Ex1 et P3/P4/Ex2, maxima par cours, coefficients, traitement des périodes inactives et version des règles. | Missions 05 et 14 |
| Présences | Retards, justifications, approbations et délai de saisie | Mission 15 |
| Recettes | Frais, échéances, réductions/exemptions, paiements partiels, reçus, corrections et remboursements. | Mission 05 (règles), Mission 16 (implémentation) |
| Dépenses | Catégories, circuit et seuils d'approbation, pièces exigées, budgets, rejets, corrections et versements partiels. | Mission 05 (règles), Mission 16 (implémentation) |
| Devises | Confirmer la convention et la date de cotation, la précision et les arrondis, le comportement si aucun taux du jour existe, le traitement des remboursements et la devise de présentation des rapports. | Mission 05 (règles), Mission 16 (implémentation) |
| Caisse | Soldes d'ouverture, clôture par devise et canal, responsabilités, écarts et rapprochement espèces/banque/Mobile Money. | Mission 05 (règles), Mission 16 (implémentation) |
| SaaS | Confirmer plans, échéances, prorata, suspension, délai de grâce et allocation d'un paiement multi-devise entre factures. | Mission 05 (règles), Missions 10 et 16 (implémentation) |
| Inscription et activation client | Confirmer le parcours « établissement indépendant » ou « organisation/groupe », la vérification du compte, l'essai éventuel, les justificatifs, l'approbation, les droits avant activation et le moyen de paiement. | Mission 05 (règles), Missions 09 à 12 |
| Rapports financiers | Sous-totaux par devise, devise de présentation et base/date de taux pour une consolidation convertie. | Mission 05 (règles), Mission 16 (implémentation) |
| Documents | Stockage, droits, conservation, formats et limites | Missions 13 et 16 |
| Notifications | Canaux, consentement, prestataires et réessais | Mission 17 |
| Audit | Conservation, consultation et export | Missions 09 et 18 |

## Cas à faire valider pendant la Mission 05

Pour recueillir ces réponses, utiliser docs/VALIDATION_METIER_MISSION_05.md.

- **Premier cas pédagogique :** choisir un établissement, un type d’école, un cycle/niveau ou parcours et une année à valider. Kiese peut être envisagé comme premier utilisateur ou organisation, sans présumer son statut de pilote. Les programmes et barèmes restent rattachés à l’établissement et aux documents qu’il a adoptés.
- **Recette scolaire :** tester un frais USD payé en partie en CDF; confirmer la date et le taux retenus, le solde, le reçu, puis la correction ou le remboursement.
- **Dépense scolaire :** suivre une dépense depuis la demande et son justificatif jusqu’à l’approbation et aux versements partiels; valider rôles, seuils, devise et historique.
- **Caisse :** clôturer et rapprocher un exemple espèces, un exemple banque et un exemple Mobile Money, en gardant les soldes séparés par devise.
- **Abonnement Botangi :** valider un paiement dans une autre devise que les factures, réparti entre plusieurs factures au taux géré par l’équipe plateforme.
- **Rapports :** approuver les sous-totaux USD/CDF et les informations affichées lorsqu’un rapport présente aussi une conversion commune.

Ces cas servent à recueillir les décisions des représentants métier; ils ne fixent encore aucun seuil, barème ou arrondi.

Ne pas inventer les réponses. Les choix validés doivent être datés et attribués dans ce journal.

## Décisions et audit du 29 décembre 2026 — imports, Mobile Money et tableaux de bord

### Import Excel

Décision du propriétaire : PhpSpreadsheet est autorisé pour lire les fichiers Excel (.xlsx) des élèves et du personnel. Les routes, modèles de fichiers et retours par ligne sont codés; le traitement repasse par les validations Laravel existantes et utilise une clé d'idempotence par ligne. PhpSpreadsheet 5.14.0 est installé; les tests API passent. Les fichiers réels des écoles restent à valider en recette. Les limites actuellement codées sont 5 Mo et 500 lignes; la politique est de garder les lignes valides et de rapporter les refusées, pas d'annuler tout le lot.

### Paiement Mobile Money d'un frais scolaire

État au 1er janvier 2027 : le portail parent consulte les frais d'un enfant lié et peut initier un paiement scolaire via FakeGateway. Le flux de paiement scolaire est distinct de celui des abonnements Botangi. La transaction peut rester en attente; le reçu scolaire n'est validé qu'après confirmation simulée du succès, avec protection contre une confirmation répétée. Le parent ne peut agir que pour ses enfants explicitement liés.

L'utilisateur a autorisé FakeGateway en développement pendant l'attente des vrais fournisseurs. En production, la confirmation devra être authentifiée ou vérifiée auprès du fournisseur, la conversion figée avec le taux de l'établissement, puis le paiement rapproché de façon idempotente. Le fournisseur réel, le rapprochement de règlement et le reversement aux écoles restent à intégrer.

Une vérification des pages officielles consultées le 29 décembre 2026 confirme que CinetPay propose des paiements et transferts et cite la RDC dans son offre; PawaPay documente dépôts et paiements sortants avec des délais de règlement distincts. Cela ne valide ni les conditions commerciales du compte Botangi, ni les opérateurs activés pour ce marchand, ni un service de séquestre/split. Confirmer ces éléments dans le compte marchand et le contrat avant production : [CinetPay paiements](https://cinetpay.com/products/payments), [conditions CinetPay](https://cinetpay.com/legal/cgu-services), [règlements PawaPay](https://www.pawapay.io/settlement-timelines).

### Encaissement agrégé et reversement aux écoles

Décision du propriétaire : le compte de collecte de Botangi est l'option par défaut afin que les écoles puissent accepter Mobile Money sans posséder leur propre compte marchand; l'établissement doit aussi pouvoir choisir son compte marchand direct. Chaque encaissement devra être attribué à un établissement et à un élève, puis rapproché par devise. Les montants à reverser, frais, statut, destination, référence fournisseur et preuve de transfert doivent être traçables.

Ce choix est une exigence produit, pas une confirmation des conditions du compte marchand ou du cadre applicable. Les conditions publiques CinetPay décrivent une offre « marque blanche » permettant à un partenaire d'agréger des marchands et d'utiliser des API de collecte et de reversement. Elles indiquent également qu'une agrégation avec les API hors autorisation peut entraîner la résiliation. L'usage multi-écoles de Botangi doit donc être approuvé par écrit par le fournisseur, avec KYC, règles de règlement, frais, remboursements, délais et destinations confirmés. CinetPay documente l'offre en RDC et les paiements Mobile Money; les opérateurs activés dépendent toutefois du compte marchand. Voir [API Direct CinetPay](https://cinetpay.com/products/api-direct), [paiements CinetPay](https://cinetpay.com/products/payments) et [conditions CinetPay](https://cinetpay.com/legal/cgu-services).

Ne pas appeler ce mécanisme « séquestre » par défaut : l'argent collecté pour une école et en attente de reversement est un solde dû/règlement de marchand, pas un paiement retenu jusqu'à une livraison. Le FakeGateway simulera les états de paiement et de reversement en développement. En production, Botangi ne doit déclarer un reçu payé qu'après vérification serveur du succès. Une école disposant d'un compte marchand direct pourra configurer ce mode et recevra le règlement du fournisseur selon son contrat.

### Comparaison AStore réutilisable

Le code AStore sépare les permissions de l'équipe plateforme des rôles propriétaire/employés, attribue des espaces précis aux employés et refuse par défaut les zones propriétaire (portefeuille, retraits, gestion du personnel). Botangi possède déjà des rôles avec portée plateforme/organisation/établissement et un refus explicite d'accès plateforme vers un tenant; poursuivre les tests de cette frontière plutôt que copier les noms ou permissions AStore. Les abonnements par établissement de Botangi sont une analogie de gestion de plan, mais les prix et commissions de boutique AStore ne s'appliquent pas.

### Tableau de bord et données de démonstration

État au 29 décembre 2026 : le tableau plateforme utilise `GET /api/v1/platform/dashboard`; deux nouveaux endpoints calculent les indicateurs organisation/établissement, avec USD et CDF séparés. La migration additive `2026_12_29_120000_grant_dashboard_permissions_to_default_roles` répare aussi les droits des rôles standards déjà en base sans remplacer les permissions existantes. Elle doit être appliquée (`php artisan migrate`), puis les utilisateurs doivent renouveler leur session. Les paiements de plateforme restent séparés des frais scolaires.

### Communiqués

L'application permet de publier des communiqués dans Botangi pour tous, parents, enseignants ou personnel. Le canal SMS a maintenant un flux FakeGateway local : les numéros liés à l'établissement sont dédoublonnés, la limite quotidienne commune est appliquée, et le journal donne le résultat simulé. Ce n'est pas un envoi réel. Un fournisseur SMS réel, l'e-mail et WhatsApp restent à configurer; aucun message ne doit être présenté comme transmis si le fournisseur n'a pas confirmé l'envoi.

### Documents vérifiables

Les reçus scolaires et tickets de dérogation concernés portent un QR vers une page publique de vérification. Laravel vérifie un jeton aléatoire stocké sous forme hachée; l'endpoint public ne livre que les informations de vérification prévues par le contrôleur. Le QR n'est pas une preuve de paiement à lui seul : il ouvre la vérification serveur. La génération de QR côté web dépend de `qrcode.react`; une vérification mobile réelle avec plusieurs lecteurs reste à effectuer.
