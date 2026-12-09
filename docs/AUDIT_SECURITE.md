# Audit de sécurité — Botangi

Date : 9 décembre 2026  
Portée : frontend et squelette API présents dans le dépôt extérieur B:\botangi. Aucun secret local n’est reproduit ici.

## Conclusion de sécurité

Le dépôt ne permet pas encore de démontrer une authentification ou une isolation multi-tenant côté serveur. Les contrôles visibles dans le frontend sont des aides d’interface. Laravel ne déclare aucune API Botangi et ne possède ni routes Sanctum, ni middleware/policies multi-tenant, ni schéma du domaine. La mise en production avec de vraies données doit attendre ces contrôles serveur et les tests de séparation entre tenants.

## Constatations

### P0 — Authentification et isolation serveur non implémentées

Preuves :
- apps/api/routes/web.php déclare seulement GET /; php artisan route:list ne trouve qu’une route applicative.
- apps/api/composer.json ne déclare pas laravel/sanctum. Le seul modèle est User et les migrations sont le jeu de démarrage Laravel.
- lib/api/client.ts documente les URLs Sanctum comme hypothèses; aucune route correspondante n’existe.
- components/layout/app-shell.tsx redirige depuis un effet React côté client. RequirePermission appelle useAuth().can() côté client.

Conséquence : aucune requête métier n’est authentifiée ou autorisée par le backend actuel. Le masquage des pages et boutons ne protège pas une ressource serveur. L’isolation des organisations, établissements et liens parent-enfant n’est pas vérifiable ni assurée.

Correction : construire l’authentification et l’API Laravel, puis appliquer policies/middleware serveur pour chaque ressource, portée organisation/établissement et lien parent-enfant. Tester les accès directs et les tentatives de changement de tenant.

### P1 — Le mode démo est activé par défaut et utilisable avec un mot de passe commun visible

Preuves :
- lib/config/env.ts définit IS_DEMO à vrai dès que NEXT_PUBLIC_API_URL est vide.
- lib/auth/auth-service.ts conserve un mot de passe de démonstration en clair et components/auth/login-form.tsx l’affiche à l’écran avec les comptes fictifs.
- Les changements sont dans demoDb() en mémoire et ne persistent pas.

Conséquence : une livraison sans variable API démarre une interface avec identité et privilèges de démonstration. Cela peut donner une fausse impression de fonctionnement en production; ce mécanisme ne constitue pas une authentification.

Correction : rendre la démo opt-in dans une configuration de développement explicite, refuser un build de production sans API configurée, masquer les comptes/identifiants de démo hors développement et ajouter un contrôle de déploiement.

### P1 — Changement du tenant actif géré uniquement par le navigateur

Preuves :
- lib/auth/auth-context.tsx lit/écrit les préférences d’organisation et d’établissement dans localStorage.
- components/layout/app-sidebar.tsx propose les sélecteurs de contexte.
- Les services reçoivent souvent schoolId ou organizationId depuis ce contexte client.

Conséquence : ces identifiants ne sont pas une preuve d’autorisation. Le serveur doit vérifier que l’utilisateur est membre du tenant demandé, même si le frontend limite les choix affichés.

Correction : dériver ou valider le contexte côté API à chaque requête; vérifier le rattachement ressource/tenant en base; enregistrer les changements de contexte pertinents.

### P1 — Permissions de l’interface incomplètes et désynchronisées

Preuves :
- La fonction can() est calculée à partir des memberships et rôles dans lib/auth/auth-context.tsx.
- app/school/teachers/page.tsx attend staff.presence; cette permission est absente de lib/demo/roles.ts.
- Aucun contrôle de permission correspondant n’existe dans le backend, puisqu’aucune route métier n’existe.

Conséquence : les actions peuvent être trop largement masquées ou, si un futur endpoint ne contrôle pas la permission, autorisées par appel direct. La saisie démo de présence aux cours est actuellement désactivée.

Correction : établir un catalogue de permissions validé, le partager comme contrat, puis appliquer les autorisations dans policies Laravel; garder les vérifications frontend uniquement pour l’expérience utilisateur.

### P1 — Accès parent-enfant pas vérifiable côté serveur

Preuves :
- features/parent/service.ts commente que l’API doit garantir que seuls les enfants liés au parent sont retournés.
- La vérification guardianLinks n’existe que dans la branche démo.
- Aucun endpoint parent n’est déclaré dans Laravel.

Conséquence : les données scolaires et financières d’un enfant sont sensibles; la sécurité ne doit pas dépendre d’un identifiant fourni par le client.

Correction : vérifier la relation authentifiée parent/enfant en base pour chaque lecture, limiter les champs exposés et tester les identifiants d’enfants appartenant à un autre compte.

### P1 — Journaux et opérations financières non fiables en mode démo

Preuves :
- Les paiements, annulations, dépenses, caisses et événements d’audit sont ajoutés à demoDb() en mémoire.
- Les entrées de démonstration et mutations disparaissent au rechargement.
- Il n’existe pas de modèle, de transaction, de journal append-only ou de tests métier côté API.

Conséquence : cette démo n’offre ni preuve comptable persistante, ni historique d’audit fiable, ni protection contre les modifications concurrentes.

Correction : conserver les mouvements financiers et annulations dans une base transactionnelle, sans suppression physique; journaliser l’acteur, le tenant, les montants, la devise et le motif avec accès restreint.

### P2 — Authentification par cookie prévue mais déploiement non défini

Preuves :
- Le client configure credentials: include et X-XSRF-TOKEN, puis appelle /sanctum/csrf-cookie.
- Aucun Sanctum, CORS, domaine stateful, cookie, rotation/révocation de session ou endpoint de login n’est configuré dans l’application Laravel auditée.

Conséquence : le flux navigateur n’est pas prêt à être exécuté contre l’API; origines/cookies/CSRF pourraient mal fonctionner ou être configurés de façon trop permissive.

Correction : décider des domaines frontend/backend, configurer Sanctum et CORS avec origines explicites, HTTPS, cookie HttpOnly/Secure/SameSite adapté et tests CSRF/session.

### P2 — Liens de redirection après connexion à vérifier

Preuves : components/auth/login-form.tsx lit le paramètre next et le transmet au routeur; un chemin commençant par / est accepté.

Conséquence : la politique exacte de navigation pour les valeurs ambiguës comme //hôte externe n’a pas été vérifiée dans un navigateur.

Correction : n’autoriser que des chemins relatifs internes normalisés, rejeter les URL absolues et tester les variantes encodées avant d’activer l’authentification réelle. Constat à confirmer par test de navigateur.

## Secrets et démonstrations

- apps/api/.env existe localement mais est ignoré par Git; ses valeurs n’ont pas été lues ni copiées dans ce rapport.
- La vérification Git ne répertorie pas apps/api/.env parmi les fichiers suivis. .gitignore exclut les fichiers .env.
- Une recherche limitée aux motifs usuels de clés privées et jetons cloud dans apps/ n’a retourné aucun chemin. Ce contrôle ne remplace pas une analyse exhaustive de secrets.
- Les données de lib/demo/seed.ts sont explicitement qualifiées de fictives dans le code. Les coordonnées et paiements de démonstration ne doivent pas être pris pour des données d’exploitation.
- Le mot de passe commun de démo est une donnée publique de démonstration, pas un secret sûr; sa valeur n’est pas répétée dans ce rapport.

## Statut

La sécurité des données réelles et l’isolation multi-tenant sont NOT_VERIFIED et non implémentées côté API à ce stade. Aucun test d’intrusion ou de navigateur n’a été exécuté.
