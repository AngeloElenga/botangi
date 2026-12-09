# Contrats API Botangi

## Statut

Ce document expose les principes de conception; les chemins et schémas définitifs sont à livrer en Mission 07. La Mission 01 a constaté que Laravel ne contient pas encore les endpoints métier attendus par le frontend.

## Principes

- API REST Laravel; stratégie de versionnement à valider.
- Laravel Sanctum est envisagé pour l’authentification web; session et CSRF doivent être définis.
- Le serveur déduit et vérifie la portée depuis le compte et ses affectations. Un identifiant reçu du navigateur ne confère pas d’accès.
- Chaque opération documente méthode, permissions, portée, validation, réponse, erreurs et audit.
- Les listes spécifient pagination, limites, filtres et tri côté serveur.
- Les écritures financières précisent devise, idempotence, allocation, statut et liens d’audit.
- Les documents sont envoyés et téléchargés par un mécanisme protégé; le nom seul n’est pas le contenu d’une pièce.
- Les réponses et erreurs ne divulguent aucune donnée d’un autre tenant ni aucun secret.

## Domaines à couvrir

Authentification et comptes; organisations et établissements; rôles et affectations; années et classes; élèves, inscriptions et parents; personnel; pédagogie, évaluations, résultats et bulletins; présences; frais, paiements et reçus; dépenses et justificatifs; caisses et mouvements; plans, abonnements, factures et allocations; rapports et audit.

## Tests de sécurité requis

Tester les accès autorisés et refusés entre organisations, entre établissements et pour les élèves non liés à un parent, y compris par accès direct à un identifiant. Une permission frontend seule n’est pas une protection. Tout contrat provisoire issu de v0 reste non validé.