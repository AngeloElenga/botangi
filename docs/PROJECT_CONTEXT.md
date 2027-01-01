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
- Authentification web envisagée : Laravel Sanctum.
- Application mobile future : Flutter.

Laravel est la source de vérité des données, permissions et règles. Aucune source métier parallèle ne doit être créée dans le frontend.

## État observé lors de la Mission 01

À la Mission 01, le frontend contenait surtout des écrans et services de démonstration et l'API métier n'était pas encore en place. Depuis, Laravel expose les principaux parcours métier (organisation, établissement, élèves/personnel, pédagogie, présences, frais/dépenses, abonnement et portail parent). Le mode démo subsiste lorsqu'aucune URL API n'est configurée. Les trois tableaux de bord ont maintenant leurs agrégats Laravel; l'import Excel attend son paquet Composer et le paiement scolaire parent en ligne reste à construire. L'inventaire API daté du 9 décembre est historique; voir docs/INVENTAIRE_API.md.

La racine Git locale est B:\botangi, son remote est AngeloElenga/botangi et main était au même commit localement et sur GitHub le 9 décembre 2026. Les nouveaux documents et rapports ne deviennent visibles sur GitHub qu’après commit et push.

## Sources

Le cahier des charges et le plan fournis par le propriétaire sont les références produit initiales. Les audits décrivent le code observé à la date de leur rédaction. Les modèles de données et contrats API restent à valider; les sujets ouverts sont listés dans docs/DECISIONS.md.

## État de travail au 29 décembre 2026

Les rôles et permissions sont vérifiés côté Laravel par portée plateforme, organisation et établissement. Les paiements CinetPay/FakeGateway existants concernent les abonnements Botangi; les frais scolaires en ligne nécessitent un flux parent séparé. La collecte Botangi est le mode demandé par défaut, avec compte marchand direct en option; la mise en production dépend d'un accord explicite d'agrégation et de reversement du fournisseur. La migration additive des permissions de tableau de bord est appliquée à la base locale; les prochaines tâches sont l'installation de PhpSpreadsheet, puis les paiements et reversements parents en USD/CDF séparés.
