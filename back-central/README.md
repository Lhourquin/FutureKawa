# FutureKawa — Back central (siège)

Le central est l’unique API consommée par le frontend. Il authentifie les utilisateurs, contrôle leurs droits et relaie les lectures et écritures vers le nœud pays. **Sa base PostgreSQL ne contient que les comptes et les données de contrôle des sessions.** Les lots, entrepôts, mesures MQTT et alertes restent gérés par les nœuds pays. Seul `BR` est raccordé dans ce PoC ; `EC` et `CO` restent au catalogue.

## Démarrage en développement

Suivre [le démarrage du monorepo](../README.md#démarrage-rapide). Depuis `back-central/`, les commandes de gestion de la base sont :

```bash
docker compose up -d --wait auth-postgres
pnpm auth:migrate
pnpm auth:seed                             # deux comptes locaux, uniquement en development
pnpm auth:add personne@example.com operator BR
```

La migration initiale `db/001-auth.sql` est idempotente et ne touche aucune base pays. `auth:add` accepte aussi `admin all` et `operator EC|CO`. Les mots de passe aléatoires sont affichés une seule fois à la création ; le seed ne réinitialise pas un compte existant. Ne pas conserver ces sorties dans des logs partagés.

## Contrat et séparation des accès

| Identité | Accès |
|---|---|
| `admin`, pays `all` | Lecture de tous les nœuds raccordés, sans écriture |
| `operator`, pays `BR`, `EC` ou `CO` | Lecture et écriture sur son seul nœud |
| Client HTTP central vers le Brésil | Secret de service `BRAZIL_API_TOKEN`, distinct du JWT utilisateur |

- `POST /api/auth/login` prend `{ email, password }` et retourne `{ accessToken }`. JWT d’une heure ; le central vérifie à chaque requête que le compte existe, est actif et correspond toujours au rôle, au pays et à la version du jeton.
- `GET /api/health` est public. Le catalogue `GET /api/countries` nécessite une session, sans restriction de pays ; les données métier sont filtrées côté serveur.
- Les détails et mesures utilisent les [routes avec un pays explicite](src/lots/ROUTES.md). Swagger local : `http://127.0.0.1:3000/api/docs`.
- Pour désactiver un compte ou révoquer ses jetons, un administrateur de la base peut désactiver le compte et incrémenter `token_version` ; incrémenter cette version aussi lors d’un changement de mot de passe.

## Hors développement

Configurer `AUTH_DATABASE_URL` vers une base dédiée avec TLS. Donner au processus central un rôle PostgreSQL de lecture sur `auth_users`, distinct du rôle de maintenance qui applique les migrations et gère les comptes. Fournir un `JWT_SECRET` aléatoire et un `BRAZIL_API_TOKEN` aléatoire séparé, via le gestionnaire de secrets du déploiement. Garder les API pays privées et chiffrer le lien interservices lorsqu’il sort de la machine. Servir le frontend et `/api` derrière la même origine HTTPS. La limite de connexion par IP est locale à chaque processus ; devant un proxy partagé, appliquer aussi une limitation au niveau du proxy.
