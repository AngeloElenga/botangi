# Journal des décisions et questions ouvertes

## Contraintes confirmées

| Sujet | Référence fournie |
| --- | --- |
| Produit | SaaS scolaire indépendant d’un établissement. |
| Pilote | Groupe Scolaire Kiese et ses quatre établissements. |
| Backend et données | Laravel REST API, MySQL cible; Laravel source unique de vérité. |
| Web | Next.js, TypeScript, React, Tailwind CSS, shadcn/ui. |
| Mobile | Flutter dans une phase ultérieure. |
| Accès | Isolation tenant côté Laravel; comptes globaux avec affectations. |
| Finances | Finances scolaires, dépenses et abonnements Botangi restent séparés; USD/CDF dans tous les flux, taux scolaire par établissement et taux plateforme par admin Botangi. |
| ITM | Le périmètre fourni décrit l'ITM comme secondaire technique A2 sur quatre années; le programme précis reste à valider avec le référentiel du pilote. |
| Abonnements | Facturation par établissement. |

## Décision technique — gestionnaire du frontend web

Le propriétaire a choisi npm. apps/web/package.json déclare npm@11.6.2; package-lock.json est le lockfile de référence. pnpm-lock.yaml et pnpm-workspace.yaml ont été retirés. Laravel continue d’utiliser Composer dans apps/api.

## Décision confirmée — USD/CDF et taux de change

Décision du propriétaire : toutes les opérations financières de Botangi prennent en charge USD et CDF. Un parent peut régler une charge ou un frais dans une devise différente de celle de son montant affiché; le système convertit avec le taux daté applicable. Cette règle s'étend aux dépenses, versements partiels, caisse, banque, Mobile Money, abonnements, factures, paiements, remboursements et rapports.

Les opérations scolaires utilisent le taux daté géré par l'établissement concerné. Les opérations financières de la plateforme Botangi, notamment les abonnements, utilisent le taux daté géré par l'équipe d'administration Botangi. Chaque opération convertie conserve les montants et devises initiaux et réglés, la valeur et la date du taux, sa portée, le montant converti et sa trace d'audit. Les changements de taux ne réévaluent pas les écritures passées.

## Cadrage ITM — éléments reçus et preuve à obtenir

Le propriétaire a transmis un cadre A2 de quatre années, des catégories d’activités pédagogiques et une ossature de cotation semestrielle. Nous les traitons comme des exigences de cadrage, à comparer aux documents de la filière effectivement enseignée à l’ITM Kiese.

La recherche a trouvé le portail [Documents publics DESS](https://dess-minsante-rdc.org/documents/publiques/), mais les documents eux-mêmes n’étaient pas accessibles dans le contenu chargé. Le document [MINESU sur le domaine des sciences de la santé](https://www.minesu.gouv.cd/images/Domaine_de_Sciences_de_la_Sant%C3%A9.pdf#page=10) décrit des cursus supérieurs/LMD; il ne valide pas le programme ITM A2.

Un rapport JICA d’octobre 2012 décrit l’A2 des ITM comme quatre années après dix années d’enseignement de base, sous la tutelle du ministère de la Santé. Un rapport final PADRHS3 d’octobre 2023 confirme que l’approche par compétences a été soutenue pour les filières infirmière et accoucheuse du secondaire et montre un référentiel infirmier, édition 2022. Ces sources corroborent le cadre général, mais ne donnent pas les référentiels de formation complets ni les règles actuelles propres à ITM Kiese : [rapport JICA 2012](https://openjicareport.jica.go.jp/pdf/12085023.pdf#page=38), [rapport JICA PADRHS3 2023](https://openjicareport.jica.go.jp/pdf/1000051522.pdf#page=493).

Le rapport PADRHS3 d’octobre 2023 signale, dans ses constats au Kongo Central, un manque de critères de délibération pour les filières autres que l’accoucheuse, des référentiels non actualisés et un mauvais usage des grilles de stage. C’est un constat de terrain, pas une règle nationale; il renforce la nécessité de valider les documents appliqués par ITM Kiese : [constats JICA/PADRHS3 au Kongo Central](https://openjicareport.jica.go.jp/pdf/1000051522.pdf#page=413).

À obtenir avant de figer les règles : filière autorisée, référentiel de compétences et référentiel de formation avec édition, planification annuelle, bulletin ITM vierge, grille de cotation des stages et décision officielle sur le passage, les seuils et les sessions de rattrapage.
Décision enregistrée : chaque établissement peut gérer les filières proposées localement via des utilisateurs autorisés; aucun catalogue complet ne sera imposé. Les permissions précises restent à définir.

## Questions à valider

| Sujet | Décision attendue | Étape |
| --- | --- | --- |
| Permissions | Matrice par rôle, action et portée, incluant la gestion des taux par établissement et par plateforme. | Missions 09 à 12 |
| Affectations | Multiplicité, dates d’effet et délégations | Mission 09 |
| Gestion des filières | Définir quels rôles peuvent créer, modifier ou désactiver les filières de leur établissement. | Missions 09, 11 et 12 |
| ITM | Obtenir les référentiels officiels de la filière et de l'édition applicables; les filières du pilote seront gérées par établissement. | Mission 05 |
| Calendrier | Année, périodes, clôtures et réinscriptions | Missions 05 et 13 |
| Cotation | Valider P1/P2/Ex1 et P3/P4/Ex2, maxima par cours, coefficients, traitement des périodes inactives et version des règles. | Missions 05 et 14 |
| Présences | Retards, justifications, approbations et délai de saisie | Mission 15 |
| Recettes | Frais, échéances, réductions/exemptions, paiements partiels, reçus, corrections et remboursements. | Mission 05 (règles), Mission 16 (implémentation) |
| Dépenses | Catégories, circuit et seuils d'approbation, pièces exigées, budgets, rejets, corrections et versements partiels. | Mission 05 (règles), Mission 16 (implémentation) |
| Devises | Confirmer la convention et la date de cotation, la précision et les arrondis, le comportement si aucun taux du jour existe, le traitement des remboursements et la devise de présentation des rapports. | Mission 05 (règles), Mission 16 (implémentation) |
| Caisse | Soldes d'ouverture, clôture par devise et canal, responsabilités, écarts et rapprochement espèces/banque/Mobile Money. | Mission 05 (règles), Mission 16 (implémentation) |
| SaaS | Confirmer plans, échéances, prorata, suspension, délai de grâce et allocation d'un paiement multi-devise entre factures. | Mission 05 (règles), Missions 10 et 16 (implémentation) |
| Rapports financiers | Sous-totaux par devise, devise de présentation et base/date de taux pour une consolidation convertie. | Mission 05 (règles), Mission 16 (implémentation) |
| Documents | Stockage, droits, conservation, formats et limites | Missions 13 et 16 |
| Notifications | Canaux, consentement, prestataires et réessais | Mission 17 |
| Audit | Conservation, consultation et export | Missions 09 et 18 |

## Cas à faire valider pendant la Mission 05

Pour recueillir ces réponses, utiliser docs/VALIDATION_METIER_MISSION_05.md.

- **ITM pilote :** choisir une filière et une année; comparer le programme, le bulletin vierge, les maxima/périodes, la grille de stage et les règles écrites de passage et de rattrapage.
- **Recette scolaire :** tester un frais USD payé en partie en CDF; confirmer la date et le taux retenus, le solde, le reçu, puis la correction ou le remboursement.
- **Dépense scolaire :** suivre une dépense depuis la demande et son justificatif jusqu’à l’approbation et aux versements partiels; valider rôles, seuils, devise et historique.
- **Caisse :** clôturer et rapprocher un exemple espèces, un exemple banque et un exemple Mobile Money, en gardant les soldes séparés par devise.
- **Abonnement Botangi :** valider un paiement dans une autre devise que les factures, réparti entre plusieurs factures au taux géré par l’équipe plateforme.
- **Rapports :** approuver les sous-totaux USD/CDF et les informations affichées lorsqu’un rapport présente aussi une conversion commune.

Ces cas servent à recueillir les décisions des représentants métier; ils ne fixent encore aucun seuil, barème ou arrondi.

Ne pas inventer les réponses. Les choix validés doivent être datés et attribués dans ce journal.