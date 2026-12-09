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
- Chaque établissement est classé selon son type et son statut; son profil pédagogique comprend les cycles, niveaux, options, filières, classes, cours, personnels, élèves et paramètres qui lui sont applicables, rattachés aux années et référentiels concernés. Les valeurs propres à une école restent isolées.
- Taux datés rattachés soit à un établissement pour ses opérations scolaires (sans héritage d’un autre établissement), soit à la plateforme Botangi pour ses opérations financières.
- Chaque opération convertie conserve un snapshot du taux (date, paire, valeur et portée), ainsi que les montants et devises d'origine et de règlement.

- Abonnement lié à un établissement; factures liées à l’abonnement; allocations reliant un paiement à plusieurs factures.
- Bulletin validé lié à l’élève, période et version figée des paramètres de calcul.

## Contraintes à intégrer

Pour un établissement de type ITM, un volet pédagogique spécialisé peut rattacher les cours à une filière, une classe et une édition de référentiel, et distinguer théorie, pratique, intégration et stage. Ces activités ne sont pas exigées des autres types d'établissements. Les périodes actives, maxima et règles de calcul restent configurables selon le référentiel applicable.

Vérifier le tenant de chaque relation scolaire. Ne pas faire confiance à un identifiant tenant reçu du client. Conserver les montants et devises d'origine, les montants et devises réglés, l'historique financier et le taux snapshot utilisé pour chaque conversion. Les taux scolaires sont isolés par établissement; le taux des opérations Botangi est rattaché à la plateforme. Les rapports ne totalisent pas directement les devises différentes. Définir l'unicité des matricules, les historiques et les règles de conservation des documents.

La Mission 06 doit décider des clés, types, index, contraintes MySQL, suppressions logiques, versionnement, rétention et migrations. Aucune entité de cette liste ne constitue un modèle définitif.