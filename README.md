# FutureKawa — PoC supervision lots café vert

Monorepo NestJS / React. Le frontend ne parle qu’au back central. Le central authentifie les utilisateurs et relaie leurs demandes au nœud pays. Les données métier restent stockées au Brésil dans ce PoC ; le siège a une base PostgreSQL distincte pour l’authentification uniquement.

## Prérequis

- Node.js ≥ 20.19 (`node -v`)
- pnpm 9 (`npm i -g pnpm@9`, même version que la CI Jenkins)
- Docker + Docker Compose (Docker Desktop sous Windows / macOS)

Les commandes ci-dessous fonctionnent dans un terminal bash/zsh (macOS, Linux) comme dans PowerShell (Windows).
Toutes se lancent depuis la racine du dépôt.

Ports utilisés : 3000, 3001, 5173, 5433 (données Brésil), 5434 (auth siège), 1883, 1025, 8025. S'ils sont déjà pris (ex : Grafana utilise 3000 par défaut, un Mosquitto installé localement utilise 1883), libérer le port avant de lancer. Pour 1883, voir [Test réel avec l'ESP32](#test-réel-avec-lesp32).

---

## Démarrage rapide

### 1. Configurer les secrets locaux et démarrer les dépendances

```bash
pnpm dev:env
docker compose --env-file back-brazil/.env -f back-brazil/docker-compose.yml up -d --wait postgres mosquitto mailhog
docker compose --env-file back-central/.env -f back-central/docker-compose.yml up -d --wait auth-postgres
```

`pnpm dev:env` crée les fichiers `.env` manquants sans écraser ceux qui existent, avec un secret JWT, un mot de passe PostgreSQL pour l’auth et un jeton de service commun aux deux backends. Pour une ancienne installation, renseigner la même valeur `BRAZIL_API_TOKEN` dans `back-central/.env`, `back-brazil/.env` et `back-brazil/server/.env` avant de relancer. Configurer aussi `AUTH_DATABASE_URL` et `JWT_SECRET` si `back-central/.env` existait déjà. Les services applicatifs démarrent à l’étape 3.

### 2. Installer les dépendances et initialiser les deux bases

```bash
pnpm install --frozen-lockfile
pnpm --filter back-brazil prisma:generate
pnpm db:push                            # schéma métier Brésil
pnpm db:seed                            # deux lots de démo, sans mesures simulées
pnpm --filter back-central auth:migrate # schéma auth uniquement
pnpm --filter back-central auth:seed    # noter les deux mots de passe affichés une seule fois
```

### 3. Lancer les services (3 terminaux, depuis la racine du dépôt)

```bash
# Terminal 1 — nœud Brésil (port 3001)
pnpm start:brazil

# Terminal 2 — back-central siège (port 3000)
pnpm start:central

# Terminal 3 — frontend (port 5173)
pnpm start:frontend
```

Ouvrir : **http://127.0.0.1:5173**

Si la connexion échoue, vérifier le statut du central sur `http://127.0.0.1:3000/api/health` et utiliser les identifiants générés à l’étape 2.

---

## Test réel avec l'ESP32

Par défaut, le broker n'accepte que les connexions de la machine elle-même (`127.0.0.1`). Pour qu'un vrai ESP32 envoie ses mesures, suivre la section **« Test réel avec un ESP32 »** de [`back-brazil/README.md`](back-brazil/README.md#test-réel-avec-un-esp32) (réseau, pare-feu Windows / macOS, configuration du firmware).

---

## Comptes de démonstration

`auth:seed` crée `admin@futurekawa.com` (lecture siège) et `brazil@futurekawa.com` (lecture et écriture au Brésil) avec des mots de passe aléatoires. Il est réservé à `NODE_ENV=development` et ne change pas les mots de passe si les comptes existent déjà. Pour créer un autre compte, voir le [README du back central](back-central/README.md).

---

## Documentation API Swagger

| Service | URL |
|---------|-----|
| Back-Brazil | http://127.0.0.1:3001/api/docs-json (secret de service requis) |
| Back-Central | http://127.0.0.1:3000/api/docs (développement) |

---

## Endpoints principaux

### Back-Brazil (nœud pays — port 3001, secret de service hors `/api/health`)

| Méthode | Endpoint | Description |
|---------|----------|-------------|
| GET | /api/health | Santé |
| GET | /api/lots | Liste lots (ordre FIFO) |
| GET | /api/lots/:id | Détail lot |
| GET | /api/lots/:id/measurements | Historique mesures IoT |
| GET | /api/alerts | Alertes actives |
| GET | /api/mqtt/status | Statut connexion MQTT |

### Back-Central (siège — port 3000, JWT hors `/api/auth/login` et `/api/health`)

| Méthode | Endpoint | Description |
|---------|----------|-------------|
| POST | /api/auth/login | Auth → JWT Bearer |
| GET | /api/countries | Liste pays |
| GET | /api/countries/:code/overview | Vue consolidée |
| GET | /api/countries/:code/lots | Lots d'un pays |
| GET | /api/countries/:code/lots/:id | Détail lot (proxy) |
| GET | /api/countries/:code/lots/:id/measurements | Mesures (proxy) |
| GET | /api/alerts | Alertes agrégées |

---

## Flux MQTT → Alertes

```
ESP32 → topic futurekawa/{country}/{warehouse}/sensors/{sensor}
         ↓
   MqttDebugService.ingest()
         ↓
   SensorLog (trace brute) + Measurement (par lot dans l'entrepôt)
         ↓
   EventEmitter.emit('measurement.ingested', { lotId })
         ↓
   AlertsService.handleMeasurementIngested()
     → vérif conditions (±3°C / ±2%) + péremption (>365 j)
     → NotificationService.send*Alert() → e-mail via Nodemailer (Mailhog en local : http://localhost:8025)
```

---

## Tests

```bash
pnpm test
pnpm --filter back-central test:e2e
```

---

## Architecture décisions

**MQTT transport** : `mqtt` npm direct — le nœud ne fait que consommer, le microservice bidirectionnel NestJS `Transport.MQTT` n'est pas nécessaire.

**Schéma Measurement** : chaque message MQTT = une ligne individuelle `(sensor, value, unit, receivedAt)` liée au lot. Aligné sur le payload ESP32 (temp et humidity envoyés séparément).

**Alertes** : double mécanisme — temps réel via EventEmitter (email) + calcul à la demande sur `GET /alerts` (REST).

**BrazilBackendClient** : cache frais 30 s, timeout 5 s et un nouvel essai en cas de panne transitoire, en lecture uniquement. Repli sur une valeur connue de 5 min au maximum, jamais sur une réponse `404`. Les écritures sont exécutées uniquement dans le nœud pays.

---

## Non implémenté (évolutions documentées)

- Multi-pays réels (EC, CO) : instancier `backend-pays` par pays + registre CountryClient dans back-central
- CQRS / Event Sourcing, Kafka/NATS : non justifiés au volume actuel
- Strategy pattern (règles d'alerte) : non justifié à 2 règles
- CASL : si les rôles deviennent granulaires
- SMTP de production : Nodemailer envoie aujourd'hui vers Mailhog (test local) — configurer un serveur SMTP réel (TLS, authentification)
