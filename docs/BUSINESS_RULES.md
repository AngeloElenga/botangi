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
| RG-016 | Les paramètres pédagogiques sont configurables par établissement et année scolaire, avec les cycles, niveaux, options, filières, référentiels et règles applicables au profil de chaque école. |
| RG-017 | Botangi prend en charge tous les types d'établissements scolaires abonnés, quels que soient leur statut et leur structure pédagogique; aucun type, cycle ou catalogue propre à un ITM ne constitue le modèle unique. |
| RG-018 | Espèces, banque et Mobile Money sont des canaux distincts. |
| RG-019 | Un bulletin validé conserve une version des règles de calcul utilisées. |
| RG-020 | Toute opération sensible est traçable. |
| RG-021 | Chaque établissement peut gérer les cycles, niveaux, options et filières qu'il propose via des utilisateurs autorisés; aucun catalogue complet n'est imposé ou codé en dur. |
| RG-022 | Tous les domaines financiers prennent en charge USD et CDF. |
| RG-023 | Une charge ou facture peut être réglée dans une autre devise; une conversion est alors appliquée au taux daté pertinent. |
| RG-024 | Chaque établissement utilise uniquement le taux géré pour ses finances scolaires; les opérations financières de Botangi utilisent le taux de portée plateforme géré par l'administration Botangi. |
| RG-025 | Chaque conversion conserve les montants et devises d'origine et de règlement, le taux appliqué, sa date, sa portée et le résultat converti. |
| RG-026 | Une mise à jour du taux ne modifie pas rétroactivement les transactions déjà enregistrées. |
| RG-027 | Les rapports n'additionnent pas directement des montants de devises différentes; toute consolidation convertie indique sa devise et la base de taux utilisée. |
| RG-028 | Les structures et règles pédagogiques sont rattachées à l'établissement, à l'année et aux cycles, niveaux, options, filières et versions de référentiel applicables; elles ne sont pas copiées automatiquement d'une école à une autre. |
| RG-029 | Les documents propres à une école peuvent être ajoutés lors de son paramétrage; ils ne sont pas un prérequis au développement du socle commun. Les fonctions dépendant d'une règle non configurée ne calculent pas de résultat par supposition. |
| RG-030 | Un client doit pouvoir créer son compte, son organisation et ses établissements sans intervention de saisie d'un administrateur Botangi; le premier compte reçoit une affectation d'administration limitée à sa propre organisation. |
| RG-031 | Les administrateurs autorisés de l'organisation cliente configurent les profils scolaires, années et structures, et invitent/affectent leurs agents. L'administration Botangi gère les paramètres de plateforme, plans, demandes et abonnements, sans administrer les équipes scolaires à la place du client. |
| RG-032 | Une organisation peut souscrire à une offre ou déposer une demande d'activation. Le cycle de paiement, de vérification, d'approbation et les droits avant activation doivent être définis; aucun statut ni contrôle financier ne doit être supposé par l'interface seule. |

USD et CDF ainsi que les conversions font partie de tous les flux financiers. Les taux sont gérés par établissement pour les opérations scolaires et par l'équipe admin Botangi pour les opérations de la plateforme. Chaque conversion conserve les montants initiaux et le taux appliqué. La précision, les arrondis, l'absence de taux, la politique de remboursement et la présentation des rapports restent à valider; voir docs/DECISIONS.md. La présence physique d'un enseignant et sa présence à une séance sont deux événements différents.

## Devises et conversion financière

- La prise en charge USD/CDF s'applique aux frais et charges scolaires, paiements, reçus, remboursements et corrections, dépenses et versements, budgets, mouvements de caisse, banque et Mobile Money, ainsi qu'aux abonnements, factures, paiements et allocations Botangi et aux rapports.
- Un parent peut régler un frais USD en CDF ou un frais CDF en USD. La même conversion peut être nécessaire lorsqu'une dépense est comptabilisée dans une devise et payée dans l'autre.
- Le taux scolaire est saisi pour l'établissement par un utilisateur autorisé de celui-ci. Le taux des opérations de la plateforme Botangi est saisi par un administrateur Botangi. La portée du taux découle du domaine de l'opération.
- Chaque encaissement ou décaissement conserve les montants d'origine et réglés, leurs devises, la date et la portée du taux appliqué, ainsi que le résultat de la conversion. Les paiements partiels gardent leur propre taux et historique.
- Un changement de taux ne recalcule pas les transactions passées. Les rapports présentent des totaux séparés par devise ou indiquent explicitement la devise et la base de taux de toute consolidation convertie.
- La convention de cotation, la précision, les arrondis, le traitement d'un taux manquant, les remboursements et la devise de présentation des rapports restent à valider dans docs/DECISIONS.md.

## Cas particulier des ITM — cadre fourni pour validation métier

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

Avant d’activer une configuration pédagogique, recueillir les documents de référence applicables au type et au parcours de l’établissement. Pour un ITM, cela inclut le référentiel de formation, la planification, la fiche de stage et le bulletin validés par les autorités compétentes, dont la DESS selon le cadre applicable. Le portail [Documents publics DESS](https://dess-minsante-rdc.org/documents/publiques/) était consultable, mais la liste des fichiers restait en chargement lors de la vérification.

## Gestion des parcours pédagogiques par établissement

Décision du propriétaire : tout établissement scolaire abonné peut gérer, selon ses permissions, les structures et offres pédagogiques qui lui sont applicables. Aucun catalogue national unique n'est codé en dur. Les règles ITM décrites dans la section précédente ne s'appliquent qu'aux établissements concernés et au référentiel qu'ils utilisent; une configuration d'une école n'est jamais imposée aux autres.
