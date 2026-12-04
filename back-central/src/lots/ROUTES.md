# Routes lots du backend central

Les lectures de détail et de mesures exigent maintenant le pays :

- `GET /api/countries/:countryCode/lots/:lotId`
- `GET /api/countries/:countryCode/lots/:lotId/measurements`

Les anciennes routes `GET /api/lots/:lotId` et `GET /api/lots/:lotId/measurements`
ont été supprimées, sans alias. Pour migrer un lien, reprendre le pays de la
liste ou de l’alerte et conserver l’identifiant du lot tel quel : le préfixe de
l’identifiant ne détermine plus le pays. Dans le front, la fiche est désormais
accessible à `/countries/:countryCode/lots/:lotId`.

Le siège (`admin`, pays `all`) consulte tous les pays en lecture seule.
Un `operator` ne peut consulter et modifier que les données de son pays. Les
routes d’écriture par pays sont inchangées ; `GET /api/countries` reste un
catalogue global pour les comptes authentifiés. `GET /api/alerts` renvoie les
alertes des nœuds raccordés dans le périmètre du compte. Pour le PoC, seul BR
est raccordé.
