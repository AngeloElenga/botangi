# Avancement Botangi

Mise à jour : 1er janvier 2027.

## Projet local et GitHub

Le dossier des applications est B:\botangi\apps; la racine Git est B:\botangi. Le dépôt est relié au remote GitHub AngeloElenga/botangi, branche main. Cette mise à jour regroupe le paiement scolaire parent FakeGateway, les QR de vérification, les corrections d’encaissement et les résultats de recette décrits ci-dessous.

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
| 13 | Élèves et personnel | Inscription, modification et imports Excel en place; PhpSpreadsheet 5.14.0 est installé. Les tests passent; les fichiers réels des écoles restent à valider en recette. |
| 14 | Gestion pédagogique | Cours, évaluations, notes, coefficients de périodes et aperçu de bulletin en cours; bulletin définitif et recette restent à finir. |
| 15 | Présences | Saisie des élèves/personnel et rapports présents; vérifier responsive, périodes de clôture et tableaux de bord. |
| 16 | Finances scolaires | Frais, paiements en caisse, reçus, dépenses, budgets et clôtures présents; paiement parent avec FakeGateway en place. Fournisseur réel, rapprochement et reversement non implémentés. |
| 17 | Espace parent | Enfants, présences, frais, résultats, communiqués, demandes de dérogation et initiation de paiement scolaire consultables; SMS réel, e-mail et WhatsApp restent externes. |
| 18 | Tests, sécurité et performances | Vérification automatisée réussie : 223 tests API (1 347 assertions), contrôle TypeScript et build Next.js. Les contrôles incluent l'isolation plateforme/établissement et l'accès aux reçus. Test de charge réaliste et recette manuelle sur téléphones restent à faire. |
| 19–20 | Pilote et production | Non commencés : dépendent de la recette métier, de la configuration fournisseur et des vérifications de sécurité. |

## Parcours d'inscription client

Le propriétaire a confirmé que l'équipe Botangi ne doit pas créer les profils scolaires, années, structures pédagogiques ni les rôles des agents à la place des établissements clients. Le parcours cible est l'inscription autonome d'un responsable, la création de son organisation et d'au moins un établissement, puis le choix d'une offre ou l'envoi d'une demande d'activation. Ces parcours ne sont pas encore implémentés côté API/web; les règles de vérification, paiement et activation restent ouvertes dans docs/DECISIONS.md.

## Priorités de réalisation immédiates

1. Recetter inscription et import d’élèves et de personnel avec des fichiers réels des écoles; PhpSpreadsheet est installé et la suite API passe.
2. Faire essayer aux parents le flux de frais Mobile Money FakeGateway, puis définir les contrats, confirmations, frais et remboursements du fournisseur réel.
3. Compléter rapprochement et reversement par établissement; la collecte Botangi attend l’accord écrit du fournisseur et le compte marchand direct reste une option prévue.
4. Préparer la recette pilote : parcours navigateur et mobile, contrôles multi-tenant et tests de charge adaptés.

Le portail parent initie maintenant un paiement scolaire via FakeGateway; une transaction en attente ne crée pas de reçu et la confirmation réussie crée le reçu de manière idempotente. Ce flux scolaire reste distinct de CinetPay/FakeGateway des abonnements BOTANGI. Le SMS des communiqués est simulé localement; envoi réel, e-mail et WhatsApp ne sont pas raccordés.

## Mission 04 — périmètre effectué

Le contrôle TypeScript et le build Next.js passent. Le dépôt web utilise npm et un seul lockfile.

## État technique résumé

Laravel expose des routes pour organisations, établissements, rôles, élèves et personnel avec imports, pédagogie, présences, finances, communiqués, portail parent, paiements scolaires simulés, dérogations et vérification documentaire. Les tableaux de bord ont des agrégats Laravel. Voir docs/INVENTAIRE_API.md.

L'audit AStore a confirmé des rôles d'employés à capacités limitées, un contrôle de route côté Laravel, des permissions admin distinctes et une passerelle Mobile Money avec états asynchrones/idempotents. Botangi reprend déjà le principe des portées distinctes. Les prix, commissions, comptes portefeuille et séquestres AStore ne sont pas transposables aux frais scolaires.

## Recette de la Mission 18 — 2 janvier 2027

- php artisan test --compact : 223 tests réussis, 1 347 assertions. Les tests de conversion de devise, d'inscription et de reçu ont été mis à jour pour suivre le comportement actuel.
- Pint a validé les trois fichiers de tests PHP modifiés.
- npm run typecheck et npm run build réussis dans apps/web.
- GET http://127.0.0.1:8000/api/v1/health répond 200.
- Les tests couvrent notamment le refus d'accès d'un administrateur BOTANGI aux ressources scolaires et le refus d'accès à un reçu d'un autre établissement.
- Aucun outil de charge n'est installé; un test de charge réaliste et la recette manuelle iPhone/Android restent à faire.
## Publication

Le lot précédent de modèle ITM et d'élargissement des écrans a été publié sous le commit f8d1797. Le présent document consigne le passage au parcours client autonome.
