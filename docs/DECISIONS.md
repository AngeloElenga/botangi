# Journal des décisions et questions ouvertes

## Contraintes confirmées

| Sujet | Référence fournie |
| --- | --- |
| Produit | SaaS scolaire indépendant d’un établissement. |
| Pilote | Groupe Scolaire Kiese et ses quatre établissements. |
| Backend et données | Laravel REST API, MySQL cible; Laravel source unique de vérité. |
| Web | Next.js, TypeScript, React, Tailwind CSS, shadcn/ui. |
| Mobile | Flutter dans une phase ultérieure. |
| Accès | Isolation tenant côté Laravel; comptes globaux avec affectations. |
| Finances | Domaines scolaire, dépenses et abonnements distincts; USD et CDF. |
| ITM | Niveaux connus : première à quatrième humanité; ne pas inventer le programme. |
| Abonnements | Facturation par établissement. |

## Décision technique — gestionnaire du frontend web

Le propriétaire a choisi npm. apps/web/package.json déclare npm@11.6.2; package-lock.json est le lockfile de référence. pnpm-lock.yaml et pnpm-workspace.yaml ont été retirés. Laravel continue d’utiliser Composer dans apps/api.
## Questions à valider

| Sujet | Décision attendue | Étape |
| --- | --- | --- |
| Permissions | Matrice par rôle, action et portée | Missions 09 à 12 |
| Affectations | Multiplicité, dates d’effet et délégations | Mission 09 |
| ITM | Matières, options, barèmes et délibérations | Cadrage et Mission 14 |
| Calendrier | Année, périodes, clôtures et réinscriptions | Missions 05 et 13 |
| Cotation | Formules, coefficients, arrondis, validation et verrouillage | Mission 14 |
| Présences | Retards, justifications, approbations et délai de saisie | Mission 15 |
| Recettes | Frais, réductions, échéances, annulations et remboursements | Mission 16 |
| Dépenses | Circuits d’approbation, pièces et paiements partiels | Mission 16 |
| Devises | Taux, conversions, arrondis et rapprochement USD/CDF | Mission 16 |
| Caisse | Sessions, contrôle et rapprochement banque/Mobile Money | Mission 16 |
| SaaS | Plans, prorata, suspension, délai de grâce, allocations | Mission 10 |
| Documents | Stockage, droits, conservation, formats et limites | Missions 13 et 16 |
| Notifications | Canaux, consentement, prestataires et réessais | Mission 17 |
| Audit | Conservation, consultation et export | Missions 09 et 18 |

Ne pas inventer les réponses. Les choix validés doivent être datés et attribués dans ce journal.