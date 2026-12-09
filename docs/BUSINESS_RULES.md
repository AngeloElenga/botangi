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
| RG-017 | Pour ITM Kiese, le périmètre connu couvre la première à la quatrième année A2; les matières et évaluations ne sont pas à inventer. |
| RG-018 | Espèces, banque et Mobile Money sont des canaux distincts. |
| RG-019 | Un bulletin validé conserve une version des règles de calcul utilisées. |
| RG-020 | Toute opération sensible est traçable. |
| RG-021 | Chaque établissement peut créer et gérer ses propres filières; les droits sont réservés aux utilisateurs autorisés. |

USD et CDF sont prévus. Les taux de change, conversions et arrondis restent à valider. La présence physique d’un enseignant et sa présence à une séance sont deux événements différents. Les autres questions sont recensées dans docs/DECISIONS.md.

## ITM — cadre fourni pour validation métier

Les points suivants viennent des informations transmises par le propriétaire du projet. Ils orientent le modèle, mais ne sont pas encore certifiés par un référentiel officiel téléchargé.

- Le cursus ITM décrit est un secondaire technique A2 sur quatre années après le cycle de base. Ne pas le confondre avec les études supérieures ISTM/LMD.
- Il n’existe pas de catalogue de cours unique à imposer à tous les ITM. Les filières ouvertes, le référentiel et son édition doivent pouvoir varier selon l’établissement et l’année scolaire.
- Séparer le référentiel de compétences du référentiel de formation. Le nombre et les intitulés des compétences peuvent varier selon l’édition; ne pas coder un nombre fixe.
- Distinguer les activités de cours théoriques, pratique en laboratoire, semaines d’intégration et stages. Elles peuvent avoir des évaluations différentes.
- Attribuer un code de cours distinct par classe et édition. Configurer pour chaque cours les périodes actives et le maximum de points applicable.
- Le schéma de cotation transmis est P1 + P2 + examen S1, puis P3 + P4 + examen S2, puis total général. Les maxima, périodes actives et coefficients sont configurables par cours.
- La formule ordinaire citée (P1 = P2 = M, examen = 2M, semestre = 4M, année = 8M) est une hypothèse à vérifier sur un bulletin ITM officiel avant implémentation.
- Les stages comportent des critères qualitatifs, une note chiffrée et des visas de l’école et du terrain. Barème, durée, signatures requises et poids exact dans les résultats restent à valider.
- Les seuils de réussite, échecs tolérés, repêchage, deuxième session et règles de passage ne sont pas fixés ici. Ils doivent être versionnés et liés à une décision ou circulaire applicable.

Avant d’activer une filière, récupérer son référentiel de formation, sa planification annuelle, une fiche de stage et un bulletin vierge validés par la DESS et l’ITM concerné. Le portail [Documents publics DESS](https://dess-minsante-rdc.org/documents/publiques/) était consultable, mais la liste des fichiers restait en chargement lors de la vérification.

## Gestion des filières par établissement

Décision du propriétaire : les utilisateurs autorisés d’un établissement peuvent enregistrer et gérer les filières réellement enseignées localement. Aucun catalogue national complet n’est imposé ou codé en dur. Les filières et référentiels restent associés à l’établissement, à l’édition et à l’année applicables. Les rôles exacts autorisés à créer, modifier ou désactiver une filière seront précisés avec la matrice des permissions.