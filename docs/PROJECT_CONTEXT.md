# Contexte du projet Botangi

## Objectif

Botangi est une plateforme SaaS multi-tenant de gestion scolaire pour tous les types d'établissements de la République démocratique du Congo. Le produit doit prendre en charge des statuts, cycles, niveaux, options et filières variés sans se limiter à un type d'école. Plusieurs organisations clientes gèrent leurs établissements dans un service commun sans mélange de données. Botangi reste indépendant de chaque école cliente.

Le Groupe Scolaire Kiese et ses établissements pourraient être parmi les premiers utilisateurs de Botangi. Leur rôle de pilote, leur calendrier et leur statut de souscription ne sont pas confirmés. Les exigences recueillies sur l'ITM décrivent un cas scolaire particulier; elles ne définissent pas le périmètre global du produit.

## Utilisateurs et périmètre

Le produit prévoit les administrateurs de plateforme, propriétaires d’organisation, directions, secrétaires, comptables, enseignants, personnel, élèves et parents. Un compte utilisateur est global; ses accès dépendent des affectations et permissions. Un parent peut suivre plusieurs enfants dans plusieurs organisations si les liens sont explicites et autorisés.

La première version couvre administration SaaS, organisations, établissements, élèves, inscriptions, parents, personnel, pédagogie, présences, recettes, dépenses, caisse, abonnements, rapports et audit. Paie complète, comptabilité générale, communication par prestataire externe et intégrations spécifiques restent à préciser. Flutter est ultérieur.

## Architecture cible

- apps/web : Next.js, TypeScript, React, Tailwind CSS et shadcn/ui.
- apps/api : Laravel REST API.
- Base cible : MySQL.
- Authentification web : Laravel Sanctum par session et CSRF.
- Application mobile future : Flutter.

Laravel est la source de vérité des données, permissions et règles. Aucune source métier parallèle ne doit être créée dans le frontend.

## État observé lors de la Mission 01

À la Mission 01, le frontend contenait surtout des écrans et services de démonstration et l'API métier n'était pas encore en place. Depuis, Laravel expose les principaux parcours métier (organisation, établissement, élèves/personnel, pédagogie, présences, frais/dépenses, abonnements, communiqués et portail parent). Le mode démo subsiste lorsqu'aucune URL API n'est configurée. Les tableaux de bord ont leurs agrégats Laravel; PhpSpreadsheet est installé pour les imports Excel; le paiement scolaire parent FakeGateway, les dérogations et la vérification de reçus/tickets sont présents. L'intégration d'un fournisseur réel, le rapprochement et les reversements restent à faire. L'inventaire API initial est historique; voir docs/INVENTAIRE_API.md.

La racine Git locale est B:\botangi, son remote est AngeloElenga/botangi et main était au même commit localement et sur GitHub le 9 décembre 2026. Les nouveaux documents et rapports ne deviennent visibles sur GitHub qu’après commit et push.

## Sources

Le cahier des charges et le plan fournis par le propriétaire sont les références produit initiales. Les audits décrivent le code observé à la date de leur rédaction. Les modèles de données et contrats API restent à valider; les sujets ouverts sont listés dans docs/DECISIONS.md.

## État de travail au 1er janvier 2027

Les rôles et permissions sont vérifiés côté Laravel par portée plateforme, organisation et établissement. Le paiement scolaire parent FakeGateway est distinct du paiement d'abonnement Botangi : il simule les états asynchrones et ne valide un reçu qu'après confirmation simulée. La collecte Botangi est le mode demandé par défaut, avec compte marchand direct en option; la production dépend d'un accord explicite d'agrégation et de reversement du fournisseur. PhpSpreadsheet est installé et les tests API passent; la validation sur classeurs réels, l'intégration fournisseur, les rapprochements et reversements restent à faire. Les dernières vérifications automatiques (1er janvier) donnent 223 tests API réussis et le typecheck/build web réussis.
