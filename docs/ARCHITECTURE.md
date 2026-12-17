# Architecture Botangi

## Architecture cible

Monorepo à la racine Git B:\botangi : apps/api pour Laravel REST, apps/web pour Next.js/TypeScript/React, docs pour les références du projet. MySQL est la base cible; Laravel Sanctum est l’option web envisagée. Flutter viendra ultérieurement.

## Responsabilités

| Couche | Rôle |
| --- | --- |
| Next.js web | Interface, validation ergonomique et appels API; aucune autorisation ou règle métier finale. |
| Laravel API | Authentification, autorisation, validation, application des règles, isolation tenant et persistance. |
| MySQL | Persistance des données avec relations et contraintes à définir. |
| Flutter futur | Client de la même API, sans backend métier parallèle. |

Flux attendu : navigateur ou application mobile vers API Laravel, puis règles et politiques serveur, puis MySQL.

## Portées et isolation

Une organisation regroupe ses établissements. Les données scolaires appartiennent à un établissement; les fonctions de plateforme peuvent être globales. Les rôles globaux, organisationnels et scolaires sont distincts. Un parent accède uniquement aux élèves explicitement associés. Le serveur vérifie la portée depuis l’utilisateur et ses affectations; un identifiant envoyé par le client ne donne aucun droit.

Le propriétaire d'une organisation cliente gère ses établissements, profils, années, structures pédagogiques et invitations/affectations de ses agents selon ses permissions. L'administration Botangi gère la plateforme, les plans, les demandes d'activation et la facturation; elle ne saisit pas les réglages scolaires des clients. Toute création et affectation reste contrôlée par Laravel.

## État observé

À l’audit, le frontend possédait des routes et services de démonstration en mémoire. Laravel ne contenait pas encore d’API métier ni de tables Botangi. La configuration observée utilisait SQLite par défaut, à aligner sur MySQL avant l’intégration.

## Contraintes

Pas d’accès direct à la base depuis le web; toutes les permissions sont appliquées côté Laravel. Les données financières validées restent traçables. Les paramètres pédagogiques dépendent de l’établissement et de l’année. Le schéma physique, le stockage documentaire et les contrats doivent être validés avant leur implémentation.
