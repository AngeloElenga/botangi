# Audit technique — Botangi

Date de l’audit : 9 décembre 2026  
Périmètre : dépôt Git ouvert dans VS Code, racine détectée à B:\botangi. L’audit est fondé sur les fichiers disponibles et les commandes consignées ci-dessous. La comparaison fonctionnelle utilise également le cahier des charges (Partie 2) et le plan de réalisation (Partie 3) transmis dans cette conversation.

## Synthèse

Le dépôt suivi contient un frontend Next.js et un squelette Laravel. L’interface propose de nombreux écrans et un adaptateur vers une API, mais l’API métier n’est pas construite : la seule route applicative recensée est la page d’accueil Laravel. En l’absence de l’URL d’API, le frontend démarre par défaut sur des données de démonstration en mémoire.

Le dépôt Git canonique se trouve à B:\botangi. Le contrôle du 9 décembre 2026 confirme que sa racine contient .git/, apps/ et docs/. Les rapports de la Mission 01 sont présents localement et non suivis par Git. README.md et AGENTS.md ont été créés pendant la Mission 02; .gitignore a été ajouté pendant la Mission 03.

## Structure constatée

| Emplacement | État constaté |
| --- | --- |
| B:\botangi\apps\web | Frontend suivi par le dépôt extérieur; 34 routes de page App Router. |
| B:\botangi\apps\api | Laravel 13, application de démarrage avec trois migrations génériques et un modèle métier User. |
| B:\botangi\docs | Rapports des Missions 01 et 02, présents localement et non suivis par Git. |
| Racine B:\botangi | Racine Git avec .git/, apps/, docs/, README.md et AGENTS.md. .gitignore reste à créer. |

La structure voulue apps/api, apps/web, docs/, AGENTS.md et README.md est désormais présente après la Mission 02. Le fichier .gitignore a été ajouté pendant la Mission 03. apps/api possède un AGENTS.md propre et la racine dispose maintenant du sien.

## Technologies et dépendances

| Composant | Version ou configuration constatée |
| --- | --- |
| Node.js / npm | Node v24.13.0, npm 11.6.2. |
| Frontend | Next.js 16.4.6, React/React DOM 19.3.1 dans l’installation, TypeScript 5.7.3, Tailwind CSS 4.3.5, shadcn 4.24.1 résolu. |
| Gestionnaire déclaré | package.json déclare pnpm 12.3.4 et le dépôt contient pnpm-lock.yaml ainsi que package-lock.json. La commande pnpm n’est pas disponible. Le nom du package reste my-project. |
| Scripts web | dev, build et start uniquement. Aucun script lint, test ou typecheck. |
| Laravel | Laravel Framework 13.46.0, PHP 8.5.0 et Composer 2.9.5. |
| Base de données | config/database.php et .env.example sélectionnent SQLite par défaut. Le fichier local .env existe mais n’a pas été lu; ses valeurs ne figurent pas dans ce rapport. La cible MySQL n’est pas reflétée dans les valeurs par défaut. |
| Dépendances Laravel | composer.json ne déclare pas Laravel Sanctum. Vite et ses ressources constituent encore une partie du squelette Laravel. |

Le frontend est organisé en routes, composants partagés, services métier sous features/, types partagés et adaptateur HTTP. Les services choisissent entre le client Laravel et une base de démonstration déterministe en mémoire. Cette séparation est lisible, mais la source métier persistante reste à construire dans Laravel. Aucune intégration Firebase ou Supabase n’a été trouvée.

## Contrôle de la structure et de la configuration

- apps/web/package.json et les deux lockfiles décrivent le frontend comme un projet nommé my-project, sans manifeste de monorepo à la racine.
- pnpm-workspace.yaml ne contient pas de déclaration packages; la présence des deux lockfiles et l’absence de pnpm rendent le gestionnaire d’installation ambigu.
- next.config.mjs active ignoreBuildErrors. Cette option peut laisser passer des erreurs TypeScript au build.
- app/layout.tsx charge Geist et Geist Mono depuis Google Fonts au moment du build. Le build dépend donc d’un accès réseau à Google Fonts ou d’une solution de polices locales.
- images.unoptimized est activé dans la configuration Next.
- Le client HTTP utilise des cookies de session et un en-tête XSRF selon une hypothèse Sanctum commentée dans lib/api/client.ts; le serveur correspondant n’existe pas encore.

## Vérifications exécutées

| Vérification | Résultat réel |
| --- | --- |
| npm ls --depth=0 | Réussi, code retour 0. Deux dépendances extraneous sont signalées dans node_modules; elles n’empêchent pas cette vérification. |
| composer validate --no-check-publish | Réussi : composer.json est valide. |
| composer check-platform-reqs | Réussi : les exigences des paquets présents dans vendor sont satisfaites sous PHP 8.5.0. |
| php artisan --version | Laravel Framework 13.46.0. |
| php artisan route:list | Une route applicative GET / recensée. Aucune route API Botangi. |
| npx tsc --noEmit | Échec : 11 diagnostics dans les écrans/composants de graphique, car TypeScript ne trouve pas de déclarations pour recharts; les rappels concernés deviennent implicitement any. |
| npm run build | Réussi après autorisation d’accès réseau : compilation terminée, 34 routes générées. Le journal indique « Skipping validation of types »; le build ne valide donc pas les types. La première tentative, confinée, avait échoué au téléchargement des deux fontes Google. |
| php artisan test | Réussi après autorisation d’écriture : 2 tests, 2 réussis, 2 assertions. La première tentative confinée avait échoué sur l’écriture du journal Laravel et du cache PHPUnit; la relance autorisée a passé. Les deux tests sont ceux du squelette Laravel : réponse HTTP de la page d’accueil et assertion true triviale. |
| Lint web | Non exécuté : aucun script ou outil lint configuré dans apps/web/package.json. |
| Tests web | Aucun script ou suite de tests web n’a été trouvé. |

Les contrôles ci-dessus sont des vérifications ponctuelles de l’état présent, pas une validation de production. La compilation et les deux tests Laravel ont abouti avec les autorisations nécessaires; le contrôle TypeScript autonome échoue encore et le build ignore ces erreurs.

## Anomalies techniques prioritaires

1. Backend métier absent : aucune route API, aucune table métier Botangi, aucun contrôle d’accès API. Les écrans ne peuvent pas être reliés à une source serveur opérationnelle.
2. Sélection SQLite par défaut, alors que MySQL est la cible déclarée.
3. Mode démo activé lorsque NEXT_PUBLIC_API_URL est absent; les actions sont alors en mémoire et perdues au rechargement.
4. Les erreurs TypeScript sont ignorées par la configuration Next, alors que npx tsc --noEmit échoue.
5. Gestion des dépendances incohérente : pnpm déclaré, pnpm-lock et package-lock présents, commande pnpm indisponible.
6. Build tributaire des polices Google distantes.

Voir AUDIT_FONCTIONNEL.md, AUDIT_SECURITE.md, INVENTAIRE_API.md et PLAN_CORRECTIONS.md pour le détail par module et les corrections proposées.


