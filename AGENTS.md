# Consignes de travail pour Botangi

## Racine et structure

La racine Git canonique est B:\botangi. Les applications sont dans apps/api et apps/web; la documentation est dans docs/. Ne pas créer un dépôt Git séparé dans apps/.

## Architecture

- Backend : Laravel REST API; base cible : MySQL.
- Web : Next.js, TypeScript, React, Tailwind CSS et shadcn/ui.
- Laravel est l’unique source de vérité des données, permissions et règles métier.
- Ne pas ajouter Firebase, Supabase ou un backend métier dans Next.js.
- Flutter est une évolution ultérieure, sauf demande explicite.

## Sécurité et données

- Laravel vérifie les permissions et l’isolation à chaque requête. Un contrôle frontend seul ne protège pas les données.
- Un parent ne voit que les élèves explicitement associés à son compte.
- Ne jamais exposer ou committer mots de passe, jetons, clés ou secrets.
- Séparer recettes scolaires, dépenses et abonnements Botangi.
- Conserver l’historique des opérations financières validées; ne pas les supprimer physiquement.
- Protéger documents et justificatifs; leur conservation reste à définir.

## Règles métier

- Une organisation peut avoir plusieurs établissements; chaque établissement appartient à une organisation.
- Les utilisateurs sont globaux; rôles, permissions et affectations déterminent leur portée.
- Les abonnements Botangi sont facturés par établissement.
- La pédagogie est configurable par établissement et année scolaire; cycles, niveaux, options, filières, référentiels, cours, évaluations et statuts varient selon le profil retenu par chaque établissement.
- Botangi est destiné à tous les établissements scolaires qui souscrivent, quels que soient leur type, statut, cycles, niveaux, options ou filières. Kiese pourrait être un premier utilisateur ou une première organisation, mais cela n'est pas confirmé. Ne jamais présenter l'ITM comme le seul modèle; rendre les structures et paramètres pédagogiques configurables par établissement et année, et ne pas transformer les réglages d'une école en défauts pour les autres.
- Toutes les opérations financières prennent en charge USD et CDF. Chaque établissement utilise uniquement son propre taux scolaire, sans héritage d'un autre établissement ou de l'organisation; les opérations de plateforme utilisent le taux administré par Botangi. Conserver les montants/devise d'origine, montants/devise réglés, taux, date et portée. Précision, arrondis, taux absent et politique de remboursement restent à valider selon docs/DECISIONS.md.
- Tenir les questions non résolues dans docs/DECISIONS.md.

## Façon de travailler

- Lire les consignes du dossier et inspecter le code avant toute modification.
- Garder les changements limités à la demande et préserver les changements préexistants.
- Ne pas affirmer qu’un test ou une commande réussit sans l’avoir exécuté.
- Distinguer faits observés, exigences fournies et propositions à valider.
- Expliquer en français ce qui a changé, où, pourquoi et comment cela a été vérifié.
- Ne pas installer de dépendances, supprimer des fichiers, restructurer Git, committer ou pousser sans demande explicite.
- Corriger les erreurs factuelles dans les rapports en les signalant; ne pas masquer les anomalies.