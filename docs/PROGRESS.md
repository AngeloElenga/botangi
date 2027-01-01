# Avancement Botangi

Mise à jour : 29 décembre 2026.

## Projet local et GitHub

Le dossier des applications est B:\botangi\apps; la racine Git est B:\botangi. Le lot de modèle ITM et d'élargissement des écrans a été poussé sur main le 17 décembre 2026 (commit f8d1797). Le travail local du 29 décembre (règles de calcul pédagogique, aperçu de bulletin et corrections associées) n'est pas encore committé.

Le dépôt reste relié à GitHub. La fiche de validation de la Mission 05 est déjà présente dans l'historique.

## Missions

| Mission | État | Résumé |
| --- | --- | --- |
| 01 — Audit complet | Terminée | Cinq rapports créés dans docs/; aucune modification applicative. Une erreur factuelle de structure a été corrigée après vérification. |
| 02 — Documentation permanente | Terminée | README, AGENTS.md et documents de contexte, exigences, architecture, règles, données, API, décisions, feuille de route et avancement. À relire avec les représentants métier. |
| 03 — Organisation du monorepo | Terminée | .gitignore racine ajouté; apps/web standardisé sur npm et un seul lockfile. |
| 04 — Corrections du frontend | Partie technique terminée | npm ci rétablit les types Recharts; npm run typecheck passe; Next.js ne masque plus les erreurs de types. Les corrections dépendantes des règles métier sont différées. |
| 05 — Finalisation des règles métier | En cours | Les règles communes sont documentées; les programmes, calendriers et barèmes propres aux écoles seront saisis lors de leur paramétrage et ne bloquent pas la construction du socle. Les règles financières encore ouvertes devront être fixées avant l'activation des paiements concernés. |
| 06 | MCD et dictionnaire de données | En cours : MCD générique pour tous les établissements; structures et règles par école/année. Les migrations initiales organisation, établissement et profil sont créées et appliquées à la base locale botangi. |
| 07 | Contrats API | En cours : API versionnée et route technique de santé créées; les contrats des ressources métier restent à définir. |
| 08 | Initialisation Laravel et MySQL | En cours : Laravel Boost installé, MySQL choisi comme référence et routes API enregistrées. apps/api/.env est configuré localement pour MySQL; les migrations Laravel et la fondation sont appliquées à botangi. |
| 09 | Inscription, authentification et architecture multi-tenant | Socle en place : Sanctum, comptes, invitations, affectations et refus d'accès plateforme vers tenant; poursuivre les essais de portée et de première connexion. |
| 10 | Administration de la plateforme | En cours : offres, abonnements par établissement, essai, FakeGateway/CinetPay et taux plateforme existent; compteurs du tableau plateforme reliés à Laravel, facturation complète à terminer. |
| 11 | Libre-service des organisations | Socle en place : gestion d'organisation, établissements, membres et invitations. Revoir les permissions et le parcours complet de chaque rôle. |
| 12 | Paramétrage des établissements | En cours : profil, années, structures et options configurables; la génération et l'ergonomie restent à améliorer. |
| 13 | Élèves et personnel | Création/modification et inscriptions en place; import Excel codé, PhpSpreadsheet pas encore installé à cause d'un téléchargement Composer bloqué. |
| 14 | Gestion pédagogique | Cours, évaluations, notes, coefficients de périodes et aperçu de bulletin en cours; bulletin définitif et recette restent à finir. |
| 15 | Présences | Saisie des élèves/personnel et rapports présents; vérifier responsive, périodes de clôture et tableaux de bord. |
| 16 | Finances scolaires | Frais, paiements caisse, reçus, dépenses, budgets, mouvements et clôture présents; paiement Mobile Money parent et reversements aux écoles absents. |
| 17 | Espace parent | Enfants liés, présences, frais, résultats et communiqués intégrés consultables; paiements Mobile Money et notifications transactionnelles absents. |
| 18 | Tests, sécurité et performances | Tests fonctionnels présents; terminer les tests permission, import, passerelle et charge avant pilote. |
| 19–20 | Pilote et production | Non commencés : dépendent de la recette métier, de la configuration fournisseur et des vérifications de sécurité. |

## Parcours d'inscription client

Le propriétaire a confirmé que l'équipe Botangi ne doit pas créer les profils scolaires, années, structures pédagogiques ni les rôles des agents à la place des établissements clients. Le parcours cible est l'inscription autonome d'un responsable, la création de son organisation et d'au moins un établissement, puis le choix d'une offre ou l'envoi d'une demande d'activation. Ces parcours ne sont pas encore implémentés côté API/web; les règles de vérification, paiement et activation restent ouvertes dans docs/DECISIONS.md.

## Priorités de réalisation immédiates

1. Renouveler la session utilisateur après l'application locale de la migration de permissions. Les tableaux plateforme, organisation et établissement ont maintenant des agrégats Laravel; USD/CDF restent séparés. Les autres environnements doivent lancer `php artisan migrate`.
2. Valider l'import Excel des élèves et du personnel, avec modèles, validation, rapport des erreurs et protection anti-doublon. PhpSpreadsheet a été autorisé et ajouté au composer.json/composer.lock le 29 décembre 2026; plusieurs tentatives Composer n'ont pas terminé le téléchargement, donc les tests d'import attendent `composer install` réussi.
3. Ajouter le paiement en ligne des frais par le parent lié, d'abord avec une passerelle de développement factice; n'émettre un reçu validé qu'après confirmation serveur fiable.
4. Obtenir l'accord marchand agrégateur et les conditions de reversement du fournisseur avant de recevoir des fonds réels; permettre aussi le compte marchand direct par établissement.

Le portail parent actuel est consultatif. Il ne lance pas de paiement scolaire en ligne. Le paiement CinetPay/FakeGateway actuellement présent concerne l'abonnement BOTANGI de l'établissement et ne doit pas être confondu avec les frais scolaires. Les communiqués intégrés fonctionnent dans l'application; le SMS utilise FakeGateway localement, tandis que l'envoi SMS réel, l'e-mail et WhatsApp restent à raccorder.

## Mission 04 — périmètre effectué

Le travail frontend a été limité aux blocages techniques : reconstruction depuis package-lock.json, réactivation du contrôle TypeScript dans Next.js et ajout du script npm run typecheck. Le contrôle TypeScript passe. Les écrans et calculs métier sont inchangés; le build complet reste à faire.

## État technique résumé

Laravel expose aujourd'hui des routes métier pour les organisations, établissements, rôles, élèves, personnel, pédagogie, présences, finances, abonnements et portail parent. L'inventaire du 9 décembre est historique et ne décrit plus le code courant. Des endpoints existent désormais pour les trois tableaux de bord. La migration additive de fin décembre donne le droit aux rôles standards déjà présents sans remplacer leurs autres permissions; elle reste à appliquer dans chaque base. Voir docs/INVENTAIRE_API.md.

L'audit AStore a confirmé des rôles d'employés à capacités limitées, un contrôle de route côté Laravel, des permissions admin distinctes et une passerelle Mobile Money avec états asynchrones/idempotents. Botangi reprend déjà le principe des portées distinctes. Les prix, commissions, comptes portefeuille et séquestres AStore ne sont pas transposables aux frais scolaires.

## Publication

Le lot précédent de modèle ITM et d'élargissement des écrans a été publié sous le commit f8d1797. Le présent document consigne le passage au parcours client autonome.
