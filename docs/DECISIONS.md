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
