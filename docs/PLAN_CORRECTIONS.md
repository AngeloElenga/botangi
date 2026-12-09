# Plan de corrections — Botangi

Date : 9 décembre 2026  
Ce plan décrit les suites recommandées après l’audit. Aucun code applicatif n’a été modifié pendant la Mission 01.

## P0 — Bloquant avant tout usage avec données réelles

### P0.1 — Construire l’API métier et les contrôles serveur multi-tenant

- Fichiers concernés : apps/api/routes/web.php, apps/api/bootstrap/app.php, apps/api/composer.json, apps/api/app/Models/User.php, apps/api/database/migrations/*; contrats clients sous apps/web/features/* et apps/web/lib/api/*.
- Preuves : une seule route Laravel GET /; aucun controller/API métier, Sanctum absent de composer.json, un modèle User et trois migrations de démarrage. Les permissions frontend sont des contrôles client.
- Conséquence : aucune fonction Botangi n’a de persistance ni d’autorisation serveur; l’isolation organisation/établissement et parent/enfant n’est pas assurée.
- Correction recommandée : finaliser les contrats; mettre en place Sanctum, modèles, migrations, policies et middleware; dériver/valider le tenant sur chaque requête; ajouter tests d’accès autorisé/refusé incluant accès direct à un autre tenant.

### P0.2 — Interdire le mode démo implicite en production

- Fichiers concernés : apps/web/lib/config/env.ts, apps/web/lib/auth/auth-service.ts, apps/web/components/auth/login-form.tsx, configuration de déploiement à définir.
- Preuves : URL API vide implique IS_DEMO=true; identifiants fictifs et mot de passe commun sont montrés sur le formulaire.
- Conséquence : un déploiement mal configuré offre des sessions de démonstration et donne une fausse impression d’authentification et de données métier.
- Correction recommandée : démo uniquement sur opt-in explicite en développement/staging; échouer au build/démarrage production si l’API manque; retirer l’accès partagé en production.

## P1 — Important avant pilote

### P1.1 — Finaliser puis valider le contrat API

- Fichiers concernés : apps/web/features/*/service.ts, apps/web/lib/api/client.ts, apps/web/types/domain.ts; futurs fichiers docs/API et OpenAPI.
- Preuves : 78 appels apiClient sont des hypothèses sans contrôleur serveur; pagination/validation/enveloppes absentes et formats camelCase/snake_case mélangés.
- Conséquence : intégration fragile, réponses incorrectes non détectées et comportements métier non définis.
- Correction recommandée : publier un contrat OpenAPI versionné avec schémas request/response, erreurs, pagination, idempotence et périmètre tenant; aligner types générés et implémentations Laravel.

### P1.2 — Rétablir une vérification TypeScript bloquante

- État : correction technique réalisée pendant la Mission 04.
- Fichiers concernés : apps/web/next.config.mjs, apps/web/package.json, dépendance Recharts.
- Constat initial : ignoreBuildErrors=true masquait les erreurs; le contrôle TypeScript antérieur signalait des diagnostics autour de Recharts.
- Correction : npm ci a reconstruit les dépendances depuis package-lock.json; le fichier de types Recharts est maintenant présent. ignoreBuildErrors a été retiré et le script typecheck a été ajouté.
- Vérification : npm run typecheck passe. Le build Next.js complet n’a pas été exécuté.
- Suite : conserver ce contrôle dans les vérifications frontend; ne pas réintroduire ignoreBuildErrors.
### P1.3 — Aligner MySQL et créer le schéma du domaine

- Fichiers concernés : apps/api/config/database.php, apps/api/.env.example, apps/api/database/migrations/*.
- Preuves : SQLite est le pilote par défaut et l’exemple; seules les tables Laravel standards sont migrées.
- Conséquence : le lancement local ne valide pas la cible MySQL et aucun domaine organisation/établissement/élève/paiement n’existe.
- Correction recommandée : fixer MySQL comme cible d’intégration, documenter l’environnement, créer les migrations relationnelles et contraintes tenant; tester sur le moteur prévu. Ne pas interpréter le contenu du .env local, qui n’a pas été lu.

### P1.4 — Harmoniser le catalogue de permissions

- Fichiers concernés : apps/web/app/school/teachers/page.tsx, apps/web/lib/demo/roles.ts, futur catalogue partagé et policies Laravel.
- Preuves : la page exige staff.presence; cette permission n’est dans aucun rôle démo. Le contrôle backend n’existe pas.
- Conséquence : édition de la présence aux cours indisponible en démo et absence de contrat d’autorisation serveur.
- Correction recommandée : convenir des permissions par action, mettre à jour les rôles et ajouter des tests UI/API; conserver la distinction entre présence physique d’un enseignant et présence à une séance.

### P1.5 — Implémenter les devises USD et CDF dans chaque flux financier

- Fichiers concernés : apps/web/features/finance/service.ts, apps/web/features/tenancy/service.ts, apps/web/app/school/finance/page.tsx, expenses/page.tsx, cash/page.tsx, apps/web/lib/demo/seed.ts, futurs modèles API.
- Preuves : le type Currency admet USD et CDF, mais formulaires et écritures de démonstration initialisent ou affichent USD exclusivement.
- Conséquence : la règle métier CDF n’est pas utilisable; les totaux ne peuvent pas être interprétés correctement en multi-devise.
- Correction recommandée : prendre en charge USD/CDF dans chaque flux, convertir avec le taux daté géré par l'établissement ou par l'admin Botangi selon le domaine, et conserver le taux appliqué et les montants d'origine. Valider avant implémentation la cotation, la précision, les arrondis, le taux manquant et les remboursements.

### P1.6 — Compléter les opérations qui sont affichées comme actives

- Fichiers concernés : apps/web/app/school/classes/page.tsx, settings/page.tsx, administration/page.tsx, staff/page.tsx, organization/users/page.tsx, platform/roles/page.tsx, features/students/service.ts et backend à créer.
- Preuves : classes, paramètres, utilisateurs et rôles sont principalement en lecture seule; pas de cycle de réinscription dédié; invitation démo crée seulement un utilisateur local sans envoi; le changement d’état vers transfere inscrit par erreur un mouvement transfert_entrant avec une note « Transfert sortant »; absence de CRUD personnel.
- Conséquence : les rôles administratifs et processus annoncés ne sont pas opérables de bout en bout.
- Correction recommandée : distinguer les limites observées dans la démo du périmètre du produit, qui vise tous les types d’établissements scolaires. Adapter les parcours persistants avec validation backend, autorisation et audit. Ne pas transformer les classes de première à quatrième humanité visibles dans la démo en limites de produit ni inventer les programmes des établissements.

### P1.7 — Compléter les justificatifs, reçus et traces sensibles

- Fichiers concernés : apps/web/app/school/expenses/page.tsx, apps/web/features/finance/service.ts, apps/web/app/school/pedagogy/page.tsx, futur stockage Laravel et journal d’audit.
- Preuves : la pièce jointe ne transmet que son nom; un paiement porte un receiptNo sans document de reçu; les journaux démo sont volatils. Les remboursements ne sont pas un flux métier défini dans les écrans.
- Conséquence : justificatifs, reçus et historique requis pour la recette ne sont pas consultables de façon persistante.
- Correction recommandée : définir autorisations et conservation des documents, produire/archiver les reçus après validation, journaliser les événements sensibles. Faire valider le besoin et le circuit de remboursement avant d’ajouter cette opération; si retenue, journaliser le remboursement et son lien au paiement initial.
## P2 — Améliorations nécessaires

### P2.1 — Clarifier et documenter la racine du monorepo

- Fichiers concernés : B:\botangi\README.md, B:\botangi\AGENTS.md, B:\botangi\docs/ et .gitignore.
- Preuves : B:\botangi est la racine Git; apps/ contient les applications. README.md et AGENTS.md ont été créés pendant la Mission 02, puis le .gitignore racine pendant la Mission 03. Les documents restent locaux et non suivis.
- Conséquence : les documents ne sont pas visibles sur GitHub avant publication; le gestionnaire JS et ses lockfiles restent à harmoniser au point P2.2.
- Correction recommandée : conserver B:\botangi comme racine; la structure documentaire et les règles d’exclusion de base sont en place. Traiter le choix du gestionnaire séparément et publier les nouveaux fichiers après revue.
### P2.2 — Choisir un seul gestionnaire de paquets

- État : traité pendant la Mission 03, selon le choix de garder npm.
- Fichiers concernés : apps/web/package.json, package-lock.json, pnpm-lock.yaml et pnpm-workspace.yaml.
- Preuves : le propriétaire a choisi npm; package.json déclare maintenant npm@11.6.2 et package-lock.json est conservé comme lockfile unique. Les deux fichiers pnpm ont été retirés. Aucun paquet n’a été installé pendant cette étape.
- Conséquence : les consignes d’installation web sont cohérentes avec le lockfile; les dépendances n’ont pas été réinstallées ni revalidées.
- Suite : utiliser npm ci lors d’une demande explicite d’installation, puis vérifier le projet avec les contrôles demandés. Ne pas recréer un second lockfile.
### P2.3 — Rendre le build indépendant de Google Fonts ou documenter son accès

- Fichiers concernés : apps/web/app/layout.tsx.
- Preuves : le build a réussi après autorisation réseau, mais sa première exécution confinée a échoué au téléchargement de Geist et Geist Mono. Une CI sans accès à fonts.googleapis.com reste dépendante de ce service.
- Conséquence : un environnement CI sans accès à fonts.googleapis.com ne peut pas compiler.
- Correction recommandée : héberger les fontes locales avec next/font/local ou assurer explicitement l’accès réseau de build.

### P2.4 — Ajouter lint et vérifications web reproductibles

- Fichiers concernés : apps/web/package.json et configuration de développement.
- Preuves : aucun script lint, test ou typecheck n’est déclaré.
- Conséquence : régressions frontend non contrôlées dans CI.
- Correction recommandée : ajouter progressivement lint et tests adaptés après validation de la structure; exécuter des tests d’authentification, de rôles, de workflow métier et d’isolation tenant sur les API.

### P2.5 — Ajouter pagination et filtres serveur

- Fichiers concernés : apps/web/features/*/service.ts, components/tables/data-table.tsx et futurs contrôleurs Laravel.
- Preuves : les listes attendent des tableaux complets; aucun paramètre de pagination/curseur serveur n’est déclaré.
- Conséquence : volume, temps de chargement et exposition des données augmentent avec la croissance.
- Correction recommandée : préciser pagination, filtres, tri autorisé et limites par rôle dans le contrat API avant d’ajouter les volumes de production.

## P3 — Facultatif ou après le pilote

- Évaluer images.unoptimized dans apps/web/next.config.mjs lorsque les besoins de déploiement et de stockage d’images seront définis.
- Ajouter instrumentation de performance et tests de charge après stabilisation des contrats et du schéma.
- Examiner les dépendances extraneous dans node_modules après avoir figé le gestionnaire et réinstallé proprement selon le lockfile retenu.



## Séquence de réalisation recommandée (Partie 3)

### Phase 1 — Cadrage et validation métier

Entretiens avec les directions, secrétaires/comptables et enseignants de profils scolaires à définir; valider les cycles, options, référentiels et règles pédagogiques, les circuits de recettes/dépenses, les cotations lorsqu'elles s'appliquent et les délibérations. Traiter le parcours ITM comme un cas particulier. Fixer les rôles, documents requis, taux datés par portée, paramètres de conversion et scénarios de correction. **Jalon : approuver les règles avant de construire le schéma métier ou d'étendre les écrans.**

### Phase 2 — Fondations SaaS

Organisations, établissements, comptes globaux, rôles/permissions contextuels, affectations et journal d’audit; implémenter isolation multi-tenant dans Laravel et tests d’accès directs. Correspond aux P0.1/P0.2 et P1.1/P1.3.

### Phase 3 — Socle scolaire

Années, cycles/niveaux, options ou filières, classes, matières/cours, personnel, élèves, inscriptions et parents/responsables, configurés selon les types d'établissements retenus. Respecter la portée de chaque établissement et ses liens parent-enfant; ne pas inventer de programmes ou règles propres à une école.

### Phase 4 — Pédagogie

Évaluations, cotations, notes, règles de calcul configurables, bulletins versionnés/validés, présences et rapports pédagogiques. Valider les règles en phase 1 avant de figer les calculs.

### Phase 5 — Finances

Frais, paiements, reçus, dépenses, budgets, caisses, banque/Mobile Money et rapports financiers, avec traçabilité, USD/CDF et conversion par taux daté géré selon la portée. Valider les paramètres restant ouverts (cotation, arrondis, taux absent, remboursement et présentation des rapports); ne pas supprimer physiquement les opérations validées.

### Phase 6 — SaaS et abonnements

Plans, abonnements par établissement, factures, règlements centralisés, allocations choisies/validées et échéances. Séparer ces opérations des recettes et dépenses scolaires.

### Phase 7 — Communication et tableaux de bord

Notifications, annonces, espace parent, consolidation, exports et impressions. Les intégrations de prestataires externes restent à spécifier avant engagement.

### Phase 8 — Tests et déploiement pilote

Automatiser les scénarios d’acceptation 1–14 du cahier des charges, tests fonctionnels, de sécurité inter-tenant et de charge adaptés; recette avec le premier client, corrections, puis déploiement progressif.

