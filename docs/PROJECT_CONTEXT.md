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

Le frontend contient des écrans et services de démonstration en mémoire. L’audit n’a pas trouvé d’API métier Laravel; sans URL API, le mode démo est utilisé et les changements ne sont pas persistants. Les détails et limites figurent dans docs/AUDIT_TECHNIQUE.md et les autres rapports d’audit.

La racine Git locale est B:\botangi, son remote est AngeloElenga/botangi et main était au même commit localement et sur GitHub le 9 décembre 2026. Les nouveaux documents et rapports ne deviennent visibles sur GitHub qu’après commit et push.

## Sources

Le cahier des charges et le plan fournis par le propriétaire sont les références produit initiales. Les audits décrivent le code observé à la date de leur rédaction. Les modèles de données et contrats API restent à valider; les sujets ouverts sont listés dans docs/DECISIONS.md.