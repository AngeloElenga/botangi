# Données et modèle conceptuel préliminaire

## Statut

Ce document liste les domaines induits par les exigences; ce n’est ni le MCD ni un schéma SQL approuvé. La Mission 06 doit fournir le MCD et le dictionnaire complets.

## Entités candidates

| Domaine | Entités candidates |
| --- | --- |
| SaaS | Organisation, établissement, plan, abonnement, facture, paiement, allocation |
| Accès | Utilisateur, rôle, permission, affectation organisation, affectation établissement, session |
| Scolarité | Élève, inscription, année, période, cycle, niveau, classe, matière |
| Famille | Parent/responsable, lien parent-élève |
| Personnel | Agent, fonction, affectation, affectation pédagogique |
| Pédagogie | Barème, évaluation, note, résultat, délibération, bulletin/version |
| Présences | Séance, présence élève, présence du personnel, présence enseignant à la séance, justification |
| Finances | Frais, charge élève, paiement, reçu, catégorie, dépense, justificatif, caisse, session, mouvement |
| Audit | Événement d’audit avec portée plateforme, organisation ou établissement |

## Relations structurantes

- Organisation 1 à N établissements.
- Utilisateur N à N organisations et établissements par affectations contextualisées.
- Élève 1 à N inscriptions au fil des années; portée et transfert à préciser.
- Élève N à N parents via un lien explicite.
- Établissement 1 à N classes, personnel, matières, paramètres et opérations scolaires.
- Abonnement lié à un établissement; factures liées à l’abonnement; allocations reliant un paiement à plusieurs factures.
- Bulletin validé lié à l’élève, période et version figée des paramètres de calcul.

## Contraintes à intégrer

Vérifier le tenant de chaque relation scolaire. Ne pas faire confiance à un identifiant tenant reçu du client. Conserver l’historique financier et l’origine des corrections. Totaliser USD et CDF séparément jusqu’à validation des conversions. Définir l’unicité des matricules, les historiques et les règles de conservation des documents.

La Mission 06 doit décider des clés, types, index, contraintes MySQL, suppressions logiques, versionnement, rétention et migrations. Aucune entité de cette liste ne constitue un modèle définitif.