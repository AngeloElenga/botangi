# Données et modèle conceptuel préliminaire

## Statut

Ce document liste les domaines induits par les exigences; ce n’est ni le MCD ni un schéma SQL approuvé. La Mission 06 doit fournir le MCD et le dictionnaire complets.

## Entités candidates

| Domaine | Entités candidates |
| --- | --- |
| SaaS | Organisation, établissement, plan, abonnement, facture, paiement, allocation |
| Accès | Utilisateur, rôle, permission, affectation organisation, affectation établissement, session |
| Scolarité | Élève, inscription, année, période, cycle, niveau, filière par établissement, classe, matière |
| Famille | Parent/responsable, lien parent-élève |
| Personnel | Agent, fonction, affectation, affectation pédagogique |
| Pédagogie | Filière, édition de référentiel, cours par classe, activité pédagogique, barème, périodes actives, maxima, évaluation, note, résultat, délibération, bulletin/version |
| Présences | Séance, présence élève, présence du personnel, présence enseignant à la séance, justification |
| Finances | Frais, charges élève, paiements et allocations, reçus, remboursements, dépenses et versements, budgets, taux de change, caisses/sessions/mouvements, comptes bancaires et Mobile Money |
| Audit | Événement d’audit avec portée plateforme, organisation ou établissement |

## Relations structurantes

- Organisation 1 à N établissements.
- Utilisateur N à N organisations et établissements par affectations contextualisées.
- Élève 1 à N inscriptions au fil des années; portée et transfert à préciser.
- Élève N à N parents via un lien explicite.
- Établissement 1 à N filières configurées, classes, personnel, matières, paramètres et opérations scolaires.
- Taux datés rattachés soit à un établissement pour les finances scolaires, soit à la plateforme Botangi pour ses opérations financières.
- Chaque opération convertie conserve un snapshot du taux (date, paire, valeur et portée), ainsi que les montants et devises d'origine et de règlement.

- Abonnement lié à un établissement; factures liées à l’abonnement; allocations reliant un paiement à plusieurs factures.
- Bulletin validé lié à l’élève, période et version figée des paramètres de calcul.

## Contraintes à intégrer

Pour le modèle ITM, le futur MCD doit permettre à un établissement de gérer ses filières et de rattacher un cours à une filière, une classe et une édition de référentiel, puis de séparer cours théorique, pratique, intégration et stage. Les périodes actives et maxima sont des paramètres par cours; ce document ne fixe ni catalogue de cours ni règles de délibération.

Vérifier le tenant de chaque relation scolaire. Ne pas faire confiance à un identifiant tenant reçu du client. Conserver les montants et devises d'origine, les montants et devises réglés, l'historique financier et le taux snapshot utilisé pour chaque conversion. Les taux scolaires sont isolés par établissement; le taux des opérations Botangi est rattaché à la plateforme. Les rapports ne totalisent pas directement les devises différentes. Définir l'unicité des matricules, les historiques et les règles de conservation des documents.

La Mission 06 doit décider des clés, types, index, contraintes MySQL, suppressions logiques, versionnement, rétention et migrations. Aucune entité de cette liste ne constitue un modèle définitif.