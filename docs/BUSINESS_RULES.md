# Règles métier Botangi

Ces règles viennent du cahier des charges transmis. Leur implémentation doit être validée par les représentants métier et testée.

| Code | Règle |
| --- | --- |
| RG-001 | Une organisation peut posséder plusieurs établissements. |
| RG-002 | Un établissement appartient à une seule organisation. |
| RG-003 | Un client ne peut accéder aux données d’un autre client. |
| RG-004 | Le propriétaire accède aux établissements de son organisation selon ses permissions. |
| RG-005 | Le directeur est limité à son établissement sauf délégation. |
| RG-006 | Le super administrateur est un rôle de plateforme. |
| RG-007 | Un compte peut posséder plusieurs rôles contextuels. |
| RG-008 | Un parent possède un profil global et peut être associé à plusieurs enfants. |
| RG-009 | Le parent accède seulement aux enfants explicitement associés. |
| RG-010 | La facturation SaaS est par établissement. |
| RG-011 | Une organisation peut régler plusieurs factures d’abonnement en une opération répartie. |
| RG-012 | Recettes scolaires et dépenses sont distinctes. |
| RG-013 | Les abonnements Botangi sont distincts des finances scolaires. |
| RG-014 | Les opérations financières validées ne sont pas supprimées physiquement. |
| RG-015 | Une dépense peut être approuvée et payée en plusieurs fois. |
| RG-016 | Les règles pédagogiques sont configurables par établissement. |
| RG-017 | Le périmètre connu de l’ITM va de première à quatrième humanité; ne pas inventer son programme. |
| RG-018 | Espèces, banque et Mobile Money sont des canaux distincts. |
| RG-019 | Un bulletin validé conserve une version des règles de calcul utilisées. |
| RG-020 | Toute opération sensible est traçable. |

USD et CDF sont prévus. Les taux de change, conversions et arrondis restent à valider. La présence physique d’un enseignant et sa présence à une séance sont deux événements différents. Les autres questions sont recensées dans docs/DECISIONS.md.