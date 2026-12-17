# Avancement Botangi

Mise à jour : 17 décembre 2026.

## Projet local et GitHub

Le dossier des applications est B:\botangi\apps; la racine Git est B:\botangi. Le lot de modèle ITM et d'élargissement des écrans a été poussé sur main le 17 décembre 2026 (commit f8d1797). Une modification locale de apps/web/next.config.mjs n'était pas incluse.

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
| 09 | Inscription, authentification et architecture multi-tenant | En cours : session Sanctum et premiers contrôles d'accès implémentés; inscription client publique, création autonome du premier compte propriétaire et isolation complète restent à réaliser. La déconnexion renvoie désormais vers /login sans paramètre next. |
| 10 | Administration de la plateforme | À faire : demandes d'activation, plans et facturation; pas de saisie du paramétrage scolaire client. |
| 11 | Libre-service des organisations | À faire : gestion de l'organisation, création d'établissements, invitations et rôles par les utilisateurs autorisés du client. |
| 12 | Paramétrage des établissements | À faire : profil scolaire, années et structure gérés par les utilisateurs autorisés de l'établissement. |
| 13 à 20 | À faire | Voir docs/ROADMAP.md. |

## Parcours d'inscription client

Le propriétaire a confirmé que l'équipe Botangi ne doit pas créer les profils scolaires, années, structures pédagogiques ni les rôles des agents à la place des établissements clients. Le parcours cible est l'inscription autonome d'un responsable, la création de son organisation et d'au moins un établissement, puis le choix d'une offre ou l'envoi d'une demande d'activation. Ces parcours ne sont pas encore implémentés côté API/web; les règles de vérification, paiement et activation restent ouvertes dans docs/DECISIONS.md.

## Prochaine priorité : parcours client autonome

Après clarification des règles générales (Missions 05 et 06), commencer par le parcours d'inscription et la création du premier propriétaire d'organisation (Mission 09). Poursuivre avec la gestion autonome des organisations et établissements (Missions 11 et 12), puis les demandes d'activation, plans et abonnements Botangi (Mission 10). Le détail des paiements SaaS reste soumis aux décisions listées dans docs/DECISIONS.md.

Le parcours d'inscription et la gestion par les clients ne sont pas encore implémentés côté API/web. La déconnexion, elle, redirige maintenant vers /login sans paramètre next.

## Mission 04 — périmètre effectué

Le travail frontend a été limité aux blocages techniques : reconstruction depuis package-lock.json, réactivation du contrôle TypeScript dans Next.js et ajout du script npm run typecheck. Le contrôle TypeScript passe. Les écrans et calculs métier sont inchangés; le build complet reste à faire.

## État technique résumé

L’audit a constaté un frontend Next.js avec des données de démonstration temporaires et un squelette Laravel sans API métier. La cible reste Laravel et MySQL. Résultats détaillés : docs/AUDIT_TECHNIQUE.md, docs/AUDIT_FONCTIONNEL.md, docs/AUDIT_SECURITE.md et docs/INVENTAIRE_API.md.

## Publication

Le lot précédent de modèle ITM et d'élargissement des écrans a été publié sous le commit f8d1797. Le présent document consigne le passage au parcours client autonome.
