# Inventaire API — Botangi

Date de première observation : 9 décembre 2026. Vérification du code : 29 décembre 2026.

## Conclusion historique et état courant

Le constat du 9 décembre ci-dessous est désormais historique. Une vérification de `routes/api.php` et `php artisan route:list --path=api/v1 --json` le 29 décembre montre des routes Laravel métier actives. Les tables d'endpoints plus bas décrivent les anciennes hypothèses frontend et ne doivent pas être prises comme un inventaire complet ou comme un contrat actuel.

L'API actuelle expose notamment l'authentification, organisations/établissements et affectations, élèves et responsables, personnel, années/structure/cours/évaluations, présences, frais/paiements/reçus, dépenses/caisses, abonnements, consultation parent et les endpoints `/api/v1/platform/dashboard`, `/api/v1/organizations/{organization}/dashboard` et `/api/v1/establishments/{establishment}/dashboard`. Ces agrégats respectent les portées serveur et gardent USD/CDF séparés. Une migration additive accorde les permissions de dashboard aux rôles standards existants; chaque base doit l'appliquer. Les routes d'import Excel élèves/personnel sont présentes, mais l'installation de PhpSpreadsheet attend encore Composer. Le paiement scolaire en ligne par le parent n'est pas exposé.

Les contrats détaillés de l'API courante restent à documenter endpoint par endpoint. Ne pas interpréter l'inventaire initial supposé ci-dessous comme une garantie de réponse ou de route.

## Convention de lecture

- Les verbes/URL ci-dessous décrivent ce que le frontend appelle ou prévoit.
- Les types de réponse entre parenthèses sont des génériques TypeScript du frontend, pas des schémas validés par le serveur.
- Les identifiants entre accolades représentent des paramètres de chemin.
- Les contrats de validation, codes d’erreur, enveloppes, pagination et formats de date n’ont pas de définition serveur trouvée.

## Hypothèses initiales frontend (9 décembre 2026) — à ne pas utiliser comme contrat courant

### Session et authentification — lib/auth/auth-service.ts, lib/api/client.ts

| Méthode et URL | Requête / réponse frontend |
| --- | --- |
| GET /sanctum/csrf-cookie | Cookie CSRF Sanctum; credentials include. |
| POST /api/auth/login | { email, password }; suivi de GET me. |
| GET /api/auth/me | SessionPayload : user, roles, organizations, schools, guardianId. |
| POST /api/auth/logout | Pas de corps métier défini; réponse ignorée. |
| POST /api/auth/forgot-password | { email }; réponse ignorée. |
| POST /api/auth/reset-password | { token, email, password, password_confirmation }; réponse ignorée. |

### Plateforme, organisations et abonnements — features/tenancy/service.ts

| Méthode et URL | Corps/query et type de réponse prévu |
| --- | --- |
| GET /api/platform/organizations | OrganizationWithStats[]. |
| POST /api/platform/organizations | Champs organisation name, kind, ownerName, city, phone, email; réponse Organization. |
| GET /api/platform/schools?organization_id=…&include=metrics | Réponse SchoolWithMetrics[]. |
| POST /api/organizations/{organizationId}/schools | Champs établissement; réponse School. |
| PATCH /api/platform/schools/{schoolId} | { status }; réponse School. |
| GET /api/platform/plans | Plan[]. |
| GET /api/platform/subscriptions | Abonnements enrichis du nom organisation/établissement. |
| PATCH /api/platform/subscriptions/{subscriptionId} | { plan_id }; réponse Subscription. |
| GET /api/platform/invoices?organization_id=… | Factures enrichies du nom organisation/établissement. |
| GET /api/platform/payments?organization_id=… | Paiements plateforme enrichis du nom organisation. |
| POST /api/platform/payments | L’implémentation transmet { organizationId, amount, method, reference }; réponse PlatformPayment. Le commentaire de contrat décrit plutôt organization_id et allocations[], donc le corps est incohérent/non finalisé. |
| GET /api/platform/audit-logs | AuditLog[]. |
| GET /api/roles | Role[]. |
| GET /api/users?organization_id=… | Utilisateurs enrichis contextLabel et roleLabel. |
| POST /api/users/invitations | { name, email, roleId, scope, scopeId }; réponse User. Aucun envoi d’invitation côté démo. |

### Élèves, classes, inscriptions et parents — features/students/service.ts

| Méthode et URL | Corps/query et type de réponse prévu |
| --- | --- |
| GET /api/schools/{schoolId}/students | StudentRow[]. |
| GET /api/schools/{schoolId}/students/{studentId} | StudentDetail. |
| POST /api/schools/{schoolId}/students | StudentInput; réponse Student. |
| POST /api/schools/{schoolId}/students/{studentId}/class-change | { class_id, note }; réponse Student. |
| POST /api/schools/{schoolId}/students/{studentId}/status | { status, reason }; réponse Student. |
| GET /api/schools/{schoolId}/classes | ClassRow[]. |
| GET /api/schools/{schoolId}/sections | Section[]. |
| GET /api/schools/{schoolId}/enrollments | Enrollment[] enrichi du nom élève/classe. |
| GET /api/schools/{schoolId}/guardians | GuardianRow[]. |

Le commentaire de students/service.ts cite aussi PATCH étudiant et transfert, mais aucun appel correspondant n’est implémenté dans le service observé.

### Pédagogie — features/pedagogy/service.ts

| Méthode et URL | Corps/query et type de réponse prévu |
| --- | --- |
| GET /api/schools/{schoolId}/years | SchoolYear[]. |
| GET /api/schools/{schoolId}/periods | Period[]. |
| GET /api/schools/{schoolId}/subjects | Subject[]. |
| GET /api/schools/{schoolId}/evaluation-types | EvaluationType[]. |
| GET /api/schools/{schoolId}/evaluations | EvaluationRow[]. |
| POST /api/schools/{schoolId}/evaluations | Champs classe, cours, période, type, libellé, maximum, date; réponse Evaluation. |
| GET /api/schools/{schoolId}/evaluations/{evaluationId}/grades | Évaluation et lignes d’élèves avec score nullable. |
| PUT /api/schools/{schoolId}/evaluations/{evaluationId}/grades | { scores: [{ studentId, score }] }; réponse void/204 supposée. |
| POST /api/schools/{schoolId}/evaluations/{evaluationId}/validate | Réponse void/204 supposée. |
| GET /api/schools/{schoolId}/classes/{classId}/report-cards?period_id=… | ReportCard[]. |

### Présences — features/attendance/service.ts

| Méthode et URL | Corps/query et type de réponse prévu |
| --- | --- |
| GET /api/schools/{schoolId}/classes/{classId}/attendance?date=… | RollEntry[]. |
| PUT /api/schools/{schoolId}/classes/{classId}/attendance | { date, entries }; réponse void/204 supposée. |
| GET /api/schools/{schoolId}/attendance/summary?date=… | Synthèse par classe. |
| GET /api/schools/{schoolId}/attendance/trend | Série statistique calculée. |
| GET /api/schools/{schoolId}/attendance/alerts?threshold=… | Alertes élèves. |
| GET /api/schools/{schoolId}/staff | StaffRow[]. |
| GET /api/schools/{schoolId}/staff-functions | StaffFunction[]. |
| GET /api/schools/{schoolId}/staff/presence?date=… | StaffPresenceRow[]. |
| POST /api/schools/{schoolId}/staff/{staffId}/check-in | { date, time }; réponse StaffPresence. |
| POST /api/schools/{schoolId}/staff/{staffId}/check-out | { date, time }; réponse StaffPresence. |
| PUT /api/schools/{schoolId}/staff/{staffId}/presence | { date, status, reason }; réponse StaffPresence. |
| GET /api/schools/{schoolId}/course-sessions?date=… | SessionRow[]. |
| PATCH /api/schools/{schoolId}/course-sessions/{sessionId} | { teacher_status }; réponse CourseSession. |
| GET /api/schools/{schoolId}/justifications | JustificationRow[]. |
| PATCH /api/schools/{schoolId}/justifications/{id} | { kind, decision }; réponse void/204 supposée. |

### Recettes, dépenses et caisses — features/finance/service.ts

| Méthode et URL | Corps/query et type de réponse prévu |
| --- | --- |
| GET /api/schools/{schoolId}/fee-categories | FeeCategory[]. |
| GET /api/schools/{schoolId}/fees | FeeRow[]. |
| POST /api/schools/{schoolId}/fees | Champs du frais; réponse Fee. |
| GET /api/schools/{schoolId}/balances | BalanceRow[]. |
| GET /api/schools/{schoolId}/students/{studentId}/charges | Liste des charges et soldes. |
| GET /api/schools/{schoolId}/payments | PaymentRow[]. |
| POST /api/schools/{schoolId}/payments | Paiement élève; réponse StudentPayment. |
| POST /api/schools/{schoolId}/payments/{paymentId}/cancel | { reason }; réponse void/204 supposée. |
| GET /api/schools/{schoolId}/expense-categories | Catégories enrichies du montant dépensé. |
| GET /api/schools/{schoolId}/expenses | ExpenseRow[]. |
| POST /api/schools/{schoolId}/expenses | Champs dépense plus submit; réponse Expense. |
| POST /api/schools/{schoolId}/expenses/{expenseId}/{submit,approve,reject,cancel} | { note }; réponse Expense. |
| POST /api/schools/{schoolId}/expenses/{expenseId}/pay | { amount, cashbox_id }; réponse Expense. |
| GET /api/schools/{schoolId}/cashboxes | CashboxRow[]. |
| GET /api/schools/{schoolId}/cash-movements?cashbox_id=… | Mouvements enrichis du nom de caisse. |
| POST /api/schools/{schoolId}/cashboxes/{cashboxId}/open | Réponse void/204 supposée. |
| POST /api/schools/{schoolId}/cashboxes/{cashboxId}/close | { counted, note }; réponse { difference }. |

### Parents et communication — features/parent/service.ts, features/communication/service.ts

| Méthode et URL | Corps/query et type de réponse prévu |
| --- | --- |
| GET /api/guardian/children | ChildSummary[]. |
| GET /api/guardian/children/{studentId} | ChildDetail. La relation parent/enfant doit être vérifiée côté serveur. |
| GET /api/schools/{schoolId}/announcements | Announcement[]. |
| POST /api/schools/{schoolId}/announcements | { title, body, audience, channels }; réponse Announcement. |
| GET /api/notifications | AppNotification[]. |
| POST /api/notifications/read-all | Réponse void/204 supposée. |

## Client HTTP, paramètres et erreurs

- lib/api/client.ts centralise GET, POST, PUT, PATCH et DELETE; tous les appels API reçoivent credentials: include et Accept: application/json.
- Corps JSON sérialisé automatiquement; FormData laisse le navigateur choisir Content-Type.
- Query params observés : organization_id, include=metrics, date, threshold, period_id, cashbox_id.
- Le client traite 204 comme void. Pour les autres réponses il appelle response.json(), puis caste le résultat vers T sans validation runtime.
- ApiError différencie 401/419, 403 et 422, conserve un message et errors?: Record<string,string[]>; messages de repli prévus pour 404 et 5xx.
- Aucune pagination, limite, curseur ou tri serveur n’est défini. Les endpoints liste attendent des tableaux complets.
- Les noms de champs alternent camelCase et snake_case (ex. organizationId dans paiements Botangi, organization_id dans la query, class_id dans les changements de classe et teacher_status pour les séances). Ce format doit être arrêté.
- Les tableaux ne définissent pas de schéma d’enveloppe JSON, de validation, de documentation OpenAPI, de version d’API ni de contrat de conflit/transaction.
- Le formulaire de reset reçoit password_confirmation même si son type d’entrée de service l’omet et l’ajoute lui-même.

## Écarts avec les exigences du cahier des charges

| Besoin | Constat sur le client API |
| --- | --- |
| Téléversement de documents et justificatifs | Aucun appel de téléversement métier constaté. Le formulaire dépense envoie seulement attachmentName; aucun contenu de fichier/FormData n’est transmis. |
| Reçu scolaire | POST paiement retourne une StudentPayment avec receiptNo, mais aucun endpoint ni type de document pour télécharger, imprimer côté serveur ou archiver un reçu. |
| Remboursement | Aucun endpoint de remboursement dans les appels recensés. Annuler un paiement n’est pas un contrat de remboursement. |
| Allocation explicite des paiements Botangi | POST /api/platform/payments ne transmet pas de liste d’allocations dans son implémentation actuelle; seul le code démo répartit automatiquement par échéance. |
| Critères de recette multi-tenant | Aucun endpoint API permettant de tester les refus d’accès propriétaire/directeur/parent; les scénarios doivent être conçus côté Laravel et automatisés. |
| Pagination et filtres des rapports | Aucun contrat de page/cursor/limite ni filtre serveur complet défini. |
## Écarts et informations manquantes

1. Aucun de ces contrats n’est implémenté ni validé par une route/controller Laravel.
2. Les commentaires des services mentionnent des routes supplémentaires ou des formes de corps différentes des appels réels.
3. Authentification, session, CSRF, invitation, pagination, filtre serveur, validation et format d’erreur attendus restent à définir.
4. Les mutations monétaires doivent transmettre les montants et devises d'origine et de règlement. Le serveur doit résoudre le taux journalier applicable selon la portée (établissement ou plateforme), conserver le snapshot de conversion et exposer les résultats; convention de cotation, arrondis, taux absent et politique de remboursement restent à valider.
5. Les opérations de caisse/paiement doivent spécifier atomicité, idempotence, références uniques, annulation et audit.
6. Les ressources tenant-scoped doivent spécifier le tenant déduit de la session, ou expliquer comment un identifiant de tenant fourni est autorisé; ne jamais le traiter comme une preuve d’accès.
7. Aucun endpoint dédié aux établissements/paramètres pédagogiques éditables, au CRUD personnel, aux délibérations ou à la configuration d’année/classe n’est présent dans le client.

