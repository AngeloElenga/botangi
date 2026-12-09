# Botangi

Botangi est une plateforme SaaS multi-tenant de gestion scolaire pour tous les types d’établissements scolaires de la République démocratique du Congo. Les niveaux, options, filières, statuts et paramètres applicables peuvent varier selon l’établissement. Le Groupe Scolaire Kiese pourrait compter parmi les premiers utilisateurs ou organisations; son rôle et la date de son démarrage ne sont pas confirmés.

## Structure

- apps/api : backend Laravel et API REST, source de vérité des données, règles métier et autorisations.
- apps/web : interface Next.js, TypeScript, React, Tailwind CSS et shadcn/ui.
- docs : exigences, architecture, règles métier, décisions, avancement et audits.
- AGENTS.md : consignes de travail applicables au dépôt.

Flutter est prévu dans une phase ultérieure et ne fait pas partie du périmètre initial.

## État actuel

La Mission 01 a constaté des écrans de démonstration dans le frontend, mais pas encore d’API métier Botangi dans Laravel. Les données de démonstration sont temporaires et ne sont pas une persistance serveur. Lire docs/PROGRESS.md et les rapports d’audit avant de considérer une fonction comme prête.

## Démarrage local

Le frontend web utilise npm 11.6.2 et package-lock.json comme lockfile unique. Depuis apps/web :

    npm ci
    npm run dev
    npm run typecheck

Laravel utilise Composer dans apps/api.

Backend, depuis apps/api :

    composer install
    php artisan serve

Configurer l’environnement local avec apps/api/.env.example. MySQL est la base cible; vérifier la configuration avant d’exécuter des migrations. Ne jamais ajouter de secrets au dépôt.

## Principes

Laravel est la source de vérité des données, autorisations et règles métier. Les accès organisationnels, scolaires et parentaux sont contrôlés côté serveur. Recettes scolaires, dépenses et abonnements Botangi restent des domaines financiers distincts et prennent tous en charge USD et CDF. Les finances scolaires utilisent le taux daté géré par chaque établissement; les opérations financières de la plateforme Botangi utilisent le taux daté géré par l'équipe admin Botangi. En cas de devises différentes, le système convertit et conserve les montants initiaux ainsi que le taux appliqué. Voir docs/BUSINESS_RULES.md et docs/DECISIONS.md pour les détails encore à confirmer.

## Documents

Consulter docs/PROJECT_CONTEXT.md, docs/CAHIER_DES_CHARGES.md, docs/ARCHITECTURE.md, docs/BUSINESS_RULES.md, docs/DATABASE.md, docs/API.md, docs/DECISIONS.md, docs/ROADMAP.md et docs/PROGRESS.md. Les rapports AUDIT_*.md et INVENTAIRE_API.md documentent la Mission 01.