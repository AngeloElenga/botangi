# Contrats API Botangi

## Statut

Principes toujours applicables. Le constat initial de Mission 01 est dépassé : Laravel expose désormais des routes métier, mais les contrats exhaustifs restent à inventorier et stabiliser en Mission 07. `docs/INVENTAIRE_API.md` distingue les anciennes hypothèses des routes actuelles. Les tableaux plateforme, organisation et établissement disposent d'agrégats Laravel. Les routes d'import Excel sont câblées mais attendent PhpSpreadsheet dans `vendor`; le paiement scolaire parent en ligne reste à développer.

## Principes

- API REST Laravel; stratégie de versionnement à valider.
- Laravel Sanctum est envisagé pour l’authentification web; session et CSRF doivent être définis.
- Le serveur déduit et vérifie la portée depuis le compte et ses affectations. Un identifiant reçu du navigateur ne confère pas d’accès.
- Chaque opération documente méthode, permissions, portée, validation, réponse, erreurs et audit.
- Les listes spécifient pagination, limites, filtres et tri côté serveur.
- Les écritures financières identifient les montants et devises de l'obligation et du règlement; le serveur résout le taux autorisé selon la portée (établissement ou plateforme) et la date puis conserve le taux effectivement appliqué et les montants convertis. Les allocations, statuts, idempotence et liens d'audit sont explicites.
- La gestion des taux vérifie la portée et les permissions: un établissement ne gère que ses taux scolaires; les taux des opérations plateforme sont gérés par l'admin Botangi.
- Les documents sont envoyés et téléchargés par un mécanisme protégé; le nom seul n’est pas le contenu d’une pièce.
- Les réponses et erreurs ne divulguent aucune donnée d’un autre tenant ni aucun secret.

## Domaines à couvrir

Authentification et comptes; organisations et établissements; rôles et affectations; années et classes; élèves, inscriptions et parents; personnel; pédagogie, évaluations, résultats et bulletins; présences; frais, paiements et reçus; dépenses et justificatifs; caisses et mouvements; taux de change USD/CDF gérés par établissement ou plateforme; plans, abonnements, factures et allocations; rapports et audit.

## Tests de sécurité requis

Tester les accès autorisés et refusés entre organisations, entre établissements et pour les élèves non liés à un parent, y compris par accès direct à un identifiant. Une permission frontend seule n’est pas une protection. Tout contrat provisoire issu de v0 reste non validé.
