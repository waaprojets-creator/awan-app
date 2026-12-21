# AWAN Ordinateur — plan de route (J9)

> Statut : **v1 vérifiée le 21.12.2026**, à valider par Walid avant tout code.
> Les hypothèses ont été confrontées à la documentation et aux modules installés (section « Vérifications »). Ce qui reste incertain est marqué « à vérifier en début de phase ».

## Objectif

1. **AWAN Windows** : logiciel installable (Electron), mêmes écrans et mêmes données que le téléphone.
2. **Synchro Wi-Fi automatique** PC ↔ téléphone, chiffrée, sans serveur ni internet.
3. **Studio graphique** sur PC : couleurs, tailles et espacements réglés à la souris, avec aperçu en direct.
4. **Exigence de Walid** : une modification graphique faite sur le PC met à jour AWAN sur le téléphone.

## Faits relevés dans le code (21.12.2026)

- Stockage : `IStorage` (get/set/delete/list/getAll/exportAll/importAll). SQLite sur Android, IndexedDB ailleurs, mémoire en dernier recours. Deux bases : `app` et `user`.
- Modules Expo importés dans `src` : expo-crypto, expo-location, expo-sensors (2), expo-speech-recognition, expo-sqlite, expo-status-bar. Notifications déclarées en plugin.
- `react-native-web` 0.19 et `react-dom` 18.3 sont déjà présents.
- Design system : `src/theme/tokens.ts`, objets `Fs`, `Fw`, `Ls`, `Lh`, `Br`, `Sp`, `Clr` figés (`as const`), lus par 95 fichiers. 61 fichiers figent leurs styles au chargement (`StyleSheet.create`). Seules les couleurs `theme.*` de `useTheme()` changent à l'exécution (sombre, clair, noir).

## Phases

### Phase 0 — Socle (aucune fonctionnalité visible)
- Installer `@expo/metro-runtime@~4.0.1` : l'export web l'exige (vérifié, l'export échoue sans). C'est le moteur d'affichage interne d'Electron, pas un site.
- Faire passer `npx expo export --platform web` de bout en bout. C'est le critère de sortie de la phase 0.
- Pour chaque module propre au téléphone, une implémentation ordinateur ou un repli explicite (masqué avec un message). Liste fermée, testée.
- CI : `tsc` et `vitest` restent la référence. On y ajoute l'export web (doit compiler).

### Phase 1 — AWAN Windows (Electron)
- Fenêtre Electron qui charge l'export web local (aucune URL distante).
- Stockage sur PC : SQLite dans le processus principal Electron, exposé au rendu par un pont IPC minimal.
  - Pourquoi : `expo-sqlite` 15.1.4 (SDK 52) n'a aucune implémentation web (vérifié dans `node_modules`), et IndexedDB est lié au profil Chromium.
  - Pilote : `node:sqlite` s'il est disponible et stable dans la version d'Electron retenue, sinon `better-sqlite3` avec `@electron/rebuild`. À vérifier en début de phase 1.
- Sécurité Electron : `contextIsolation`, `sandbox`, pas de `nodeIntegration`, CSP stricte, navigation et ouverture de fenêtres bloquées.
- Paquet d'installation Windows (`.exe`) avec **Electron Forge**, l'outil maintenu par Electron et recommandé par sa documentation de signature.
- Sans signature, Windows SmartScreen avertira à l'installation. Option la moins chère selon la documentation Electron : Azure Artifact Signing, payant. Décision de Walid.

### Phase 2 — Synchro Wi-Fi
- **Appairage** : le PC affiche un QR code (adresse IP, port, clé secrète de 256 bits, identifiant). Le téléphone le scanne une fois.
- **Transport** : le PC écoute sur le réseau local. Le téléphone le joint à l'ouverture d'AWAN, puis à intervalle tant qu'il est ouvert.
  - Android bloque le trafic HTTP non chiffré par défaut depuis l'API 28 (vérifié, doc Android). Une règle par domaine ne couvre pas une IP inconnue d'avance.
  - Choix retenu : **socket TCP brute** (`react-native-tcp-socket`), hors de la politique HTTP, sans autoriser le HTTP en clair dans toute l'application. Compatibilité Expo SDK 52 et nouvelle architecture **non vérifiée** : à tester en début de phase 2. Repli : autoriser le trafic en clair, acceptable seulement parce que tout est chiffré de bout en bout. Décision à documenter.
- **Chiffrement** : AES-256-GCM (`@noble/ciphers`) avec la clé du QR code, nonce aléatoire par message.
  - `@noble/ciphers` exige `crypto.getRandomValues` (vérifié, sa doc). `expo-crypto` le fournit (vérifié, doc Expo). Branchement à tester sous Hermes avant le premier chiffrement.
  - La doc de noble limite le nombre de messages par clé avec des nonces aléatoires : rotation de clé prévue (compteur, et nouvel appairage au-delà du seuil).
- **Contenu** : journal des modifications par clé (horodatage, appareil, suppression). Envoi des seules différences depuis la dernière synchro.
- **Conflits** : la modification la plus récente l'emporte, clé par clé.
- **Découverte** : IP mémorisée. Si l'IP du PC change, nouveau scan du QR code. mDNS reporté : `react-native-zeroconf` n'a pas de compatibilité confirmée avec SDK 52 et la nouvelle architecture, et `expo-zeroconf` est trop jeune (v0.0.3). Suggestion pour Walid : réserver l'IP du PC dans la box.
- **QR code** : `expo-camera` (absent du projet) lit les QR codes sur Android (`barcodeScannerSettings`, `onBarcodeScanned`, doc Expo actuelle). Module natif : recompilation de l'application téléphone, sur accord.

### Phase 3 — Studio graphique
- Page du logiciel Windows : sélecteurs de couleurs et curseurs, limités aux jetons de `tokens.ts`.
- Aperçu en direct sur le PC.
- **Diffusion au téléphone par la synchro** (exigence de Walid) : le thème devient une donnée (`ui.theme`), synchronisée comme le reste.
  - Application sur le téléphone au démarrage d'AWAN, avant le premier affichage. Lecture synchrone par `openDatabaseSync`/`getFirstSync` (présents dans expo-sqlite 15.1.4, vérifié), puis valeurs reportées dans les objets de `tokens.ts` avant qu'aucun écran ne fige ses styles.
  - Les 95 fichiers qui lisent les jetons restent inchangés.
  - Pas de redémarrage forcé : redémarrer par le code demande soit `expo-updates`, soit un module natif, avec des plantages signalés en version release. AWAN affiche « Nouveau thème reçu : appliqué au prochain démarrage ».
- `tokens.ts` reste la valeur par défaut. Le thème réglé est une surcouche, remise à zéro en un geste.

## Dérives et erreurs anticipées (et parade)

| # | Risque | Parade |
|---|---|---|
| D1 | **Données financières envoyées au PC**, contraire à J6 (« zéro donnée financière quitte l'appareil ») | `finance.*` exclu de la synchro par défaut. Option explicite à décider par Walid. Test d'audit étendu |
| D2 | Synchro qui écrase des données (horloges désaccordées, modification simultanée) | Horloge logique en plus de l'heure. Tests de conflits. Sauvegarde automatique avant la première synchro |
| D3 | Suppressions qui « ressuscitent » | Marqueurs de suppression conservés et synchronisés |
| D4 | Clé de synchro volée (capture du QR code) | QR affiché seulement pendant l'appairage. Clé stockée dans le coffre sécurisé. Bouton « oublier cet appareil » |
| D5 | Android bloque le trafic local non chiffré en version release [H4] | Charge utile chiffrée et règle réseau ciblée, ou socket brute. À trancher après vérification |
| D6 | Thème illisible (contraste) ou tailles absurdes | Bornes par jeton et contrôle de contraste WCAG avant validation |
| D7 | Rendu différent PC/téléphone (polices, gestes, défilement) | Liste des écarts acceptés. Capture sur les deux, règle 7 |
| D8 | Module téléphone appelé sur PC : plantage | Garde de plateforme centralisée. Test qui liste les imports natifs et exige un repli |
| D9 | Electron mal configuré : code distant exécuté | Liste de contrôle sécurité Electron vérifiée par un test sur la configuration |
| D10 | Dérive du design system (valeurs en dur dans le studio) | Le studio ne manipule que des jetons. Garde CI existante inchangée |
| D11 | Deux bases (`app`, `user`) mal synchronisées | Tranché en phase 2 : base `user` seule synchronisée |
| D12 | Migrations de schéma différentes entre PC et téléphone (versions décalées) | Version d'application échangée à l'appairage. Synchro refusée si les schémas diffèrent, avec un message clair |
| D13 | Windows SmartScreen bloque l'installeur non signé | Prévenir Walid. Signature de code en option payante, décision à lui |
| D14 | Synchro impossible application fermée (limites Android) | Annoncé : synchro à l'ouverture et pendant l'usage seulement |
| D15 | Thème appliqué trop tard : des écrans gardent l'ancien style | Module d'amorçage importé en premier dans `index.js`. Test qui vérifie l'ordre d'import et qu'aucun `StyleSheet.create` ne s'exécute avant |
| D16 | Module natif sans compatibilité nouvelle architecture (tcp-socket, caméra) | Prototype isolé et test sur émulateur avant de construire dessus. Repli documenté pour chacun |
| D17 | Trop de messages sous une même clé (limite AES-GCM à nonce aléatoire) | Tranché en phase 2 : clés neuves à chaque échange |
| D18 | Version d'Electron sans mises à jour de sécurité | Electron tenu à jour, version vérifiée à chaque jalon (doc sécurité Electron) |

## Vérifications (21.12.2026)

| # | Hypothèse | Résultat | Source |
|---|---|---|---|
| H1 | Export web d'AWAN (React Navigation) | ⚠️ Échoue aujourd'hui : il manque `@expo/metro-runtime@~4.0.1`. Réussite complète non vérifiée | Essai local `npx expo export --platform web` |
| H2 | Support web des modules | expo-sqlite : ❌ aucune implémentation web en 15.1.4. expo-notifications : ❌ pas de planification web (doc actuelle). expo-secure-store : ❌ web non listé. expo-location : ✅ web listé. expo-sensors : partiel (podomètre et baromètre Android/iOS seulement). Notifications PC via l'API Electron | `node_modules` + docs.expo.dev (servies en version 58, pas 52) |
| H3 | API SQLite synchrone sur le téléphone | ✅ `openDatabaseSync`, `getFirstSync`, `getAllSync`, `runSync` présents | `node_modules/expo-sqlite` 15.1.4 |
| H4 | Trafic en clair bloqué sur Android | ✅ Bloqué par défaut depuis l'API 28. Règle par domaine possible, pas par plage d'IP | developer.android.com, configuration de sécurité réseau |
| H5 | mDNS | ⚠️ Pas de module confirmé pour SDK 52 et la nouvelle architecture : reporté | Recherche npm et forums Expo |
| H6 | AES-GCM sous Hermes | ✅ en principe (`@noble/ciphers` et `getRandomValues` d'expo-crypto). Branchement à tester | Docs noble-ciphers et Expo Crypto |
| H7 | Sécurité Electron | ✅ `contextIsolation`, sandbox (défaut depuis Electron 20), pas de `nodeIntegration`, contenu local uniquement, Electron à jour | electronjs.org, tutoriel sécurité |
| H8 | Empaquetage et signature | ✅ Electron Forge recommandé. Signature Azure Artifact Signing (payante) pour éviter SmartScreen, affirmation non recoupée côté Microsoft | electronjs.org, signature de code |
| H9 | Lecture de QR code | ✅ expo-camera lit les QR codes sur Android, mais module absent : recompilation | docs.expo.dev Camera (version actuelle) |

Limite : les pages « v52 » de docs.expo.dev affichaient la documentation du SDK 58. Les points propres au SDK 52 ont été vérifiés dans `node_modules`, sinon ils sont marqués.

## Hypothèses initiales

- [H1] Expo SDK 52 exporte une application React Navigation (sans expo-router) pour le web (`expo export -p web`).
- [H2] Support web de chaque module utilisé : expo-sqlite, expo-crypto, expo-location, expo-sensors, expo-notifications, expo-secure-store, expo-speech-recognition.
- [H3] expo-sqlite SDK 52 offre une API synchrone (`openDatabaseSync`) pour appliquer le thème avant le premier rendu.
- [H4] Android bloque le trafic non chiffré par défaut (API ≥ 28) ; la WebSocket et `fetch` de React Native y sont soumis.
- [H5] Découverte mDNS : module React Native compatible SDK 52 et bibliothèque Node côté Electron.
- [H6] AES-GCM en JavaScript sous Hermes (@noble/ciphers) avec aléa via expo-crypto.
- [H7] Liste de contrôle sécurité Electron officielle.
- [H8] Empaquetage Windows : electron-builder ou Electron Forge ; signature et SmartScreen.
- [H9] Lecture d'un QR code sur le téléphone : expo-camera (module natif, recompilation).

## Avancement

### Phase 0 — faite le 21.12.2026 (branche `feat/j9-ordinateur`)
- `@expo/metro-runtime@~4.0.1` installé : `npx expo export --platform web` passe (vérifié en local, ajouté à la CI).
- AWAN s'affiche et fonctionne dans un navigateur sur PC (vérifié : écran de verrouillage, puis tableau de bord avec les données de démo, stockage IndexedDB).
- `src/platform/platform.ts` : `IS_NATIVE` et liste fermée `DESKTOP_MODULE_POLICY` (9 modules Expo). Test `tests/unit/desktop-platform.test.ts` : tout module importé est listé, et tout fichier qui importe un module téléphone-seul teste la plateforme.
- Gardes posées : notifications des tâches, des prières et du repos (sport) ; boussole Qibla (magnétomètre absent : angle fixe) ; bouton micro et réglage VOCAL masqués sur PC (le moteur vocal web enverrait la voix en ligne).

**Correction (21.12.2026, phase 1)** : l'export web de la phase 0 compilait, mais en production il échouait au démarrage (« Requiring unknown module » sur les imports dynamiques : stockage, données de démo, Coach). La vérification de la phase 0 avait été faite en mode développement, qui masquait le problème. Corrigé en phase 1 : export en un seul fichier (`EXPO_NO_BUNDLE_SPLITTING`, script `desktop/build-web.cjs`), contrôlé par la CI.

### Phase 1 — faite le 21.12.2026 (branche `feat/j9-electron`)
- Projet séparé `desktop/` (son propre `package.json`, car le point d'entrée de la racine appartient à Expo) : Electron 45.8.2, Electron Forge 8.1.2.
- Stockage : `node:sqlite` (Node 24.24 intégré à Electron 45, SQLite 3.54.1, vérifié), aucun module natif. Bases `awan-user.db` et `awan-app.db` dans `%APPDATA%\AWAN`. Côté AWAN : `DesktopStorage` (transactions réelles, plafond 10 Mo, finances exclues de la sauvegarde). `safeStorage` passe aussi par SQLite sur PC (une seule base, synchronisable en phase 2).
- Pont `awanDesktop` : 8 opérations de stockage seulement, chaque appel contrôlé (`desktop/ipc.cjs`) et accepté uniquement depuis `app://awan`.
- Sécurité (tutoriel Electron) : isolation, bac à sable, pas de Node dans la page (vérifié : `typeof require` = undefined), politique de contenu sans réseau, navigation, fenêtres et webview bloquées, aucune autorisation accordée, une seule instance. Version installée : fuses verrouillées (vérifié avec `@electron/fuses read`), port de débogage refusé (vérifié : le logiciel se ferme).
- Vérifié sur PC : déverrouillage, tableau de bord, données de démo écrites dans SQLite (2873 entrées), toujours présentes après redémarrage.
- Installeur : `npm run make` dans `desktop/` → `desktop/out/make/squirrel.windows/x64/AWAN-Setup.exe` (157 Mo, non signé). Non installé ni testé à l'installation.
- Fabrication : `npm run desktop:web` (racine), puis dans `desktop/` : `npm ci` et `npm run make`. Lancement sans installer : `npm start` dans `desktop/` (sous l'application Claude, retirer la variable héritée `ELECTRON_RUN_AS_NODE`).
- Non vérifié : l'affichage de la version empaquetée (processus lancé, fenêtre non capturée), les autres écrans que le tableau de bord sur PC.

### Phase 2 — en cours le 21.12.2026 (branche `feat/j9-synchro`)
- **Suivi des écritures** : `TrackedStorage` enveloppe la base utilisateur ; chaque clé reçoit une date (horloge hybride, `~sync.m.<clé>`), les suppressions laissent une trace. Existant sans date = plus ancien que tout.
- **Périmètre (D11 tranché)** : seule la base utilisateur est synchronisée ; la base `app` ne sert pas hors stockage. Jamais envoyés : `finance.`, `~sync.`, marqueurs de migration et de démo.
- **Chiffrement (D17 tranché)** : clés neuves à chaque échange (HKDF depuis la clé du QR code et deux aléas), une par sens ; numéro de message lié au chiffrement (rejeu, réordre, renvoi refusés). La limite de messages par clé ne peut plus être atteinte.
- **Premier appairage** : le PC sauvegarde ses données (`%APPDATA%\AWAN\sauvegardes`), puis adopte celles du téléphone. Ensuite, la modification la plus récente l'emporte, clé par clé.
- **Versions (D12)** : les numéros de schéma doivent être identiques des deux côtés, sinon refus avec message.
- **PC** : serveur sur le port 47321, adresses du réseau local seulement, une connexion à la fois, 60 s d'inactivité, 64 Mo maximum. Clé d'appairage dans le coffre Windows (`safeStorage`). Le PC ne charge plus les données de démo.
- **Téléphone** : `react-native-tcp-socket` 6.4.3, appel du PC à l'ouverture puis toutes les minutes au premier plan ; appairage dans `expo-secure-store` ; lecture du QR code par `expo-camera` (micro non demandé).
- **Vérifié** : 2185 tests (dont dialogue complet sur une vraie connexion réseau locale, coupée en morceaux) ; sur PC, QR code affiché, serveur à l'écoute, arrêt après « oublier ».
- **Non vérifié** : le téléphone (recompilation nécessaire, accord de Walid), le pare-feu Windows (une fenêtre demandera l'autorisation au premier démarrage du serveur), la synchro réelle PC ↔ téléphone.
- **Écart connu** : sur le téléphone, le chargement automatique des données de démo, s'il se déclenche, sera synchronisé vers le PC.

### Écarts relevés en phase 0 (non corrigés)
- **Polices** : `Cairo` et `JetBrains Mono` sont demandées mais aucun fichier de police n'est embarqué (ni `expo-font`, ni `assets/fonts`). Sur PC, rendu en police à empattements. Sur le téléphone, police système probable (déduction, non vérifié). Correction = embarquer les polices des deux côtés, donc recompilation du téléphone : décision de Walid.
- **Avertissement « Unexpected text node »** (développement web seulement) : une chaîne vide rendue dans un conteneur. Aucun effet visible. Origine non localisée.
- **Géolocalisation dans Electron** : non vérifiée. À défaut, position mémorisée ou Qibla par défaut (comportement existant).

## Décisions réservées à Walid

1. Synchroniser ou non les données financières (D1). Recommandation : **non** par défaut, conformément à J6.
2. Signature de code payante (D13).
3. Chaque recompilation de l'application téléphone : caméra et socket TCP, regroupées en une seule si possible.
4. Repli en trafic en clair chiffré si la socket TCP échoue (phase 2).
5. Embarquer les polices Cairo et JetBrains Mono (PC et téléphone, recompilation). **Accord de Walid le 21.12.2026, à faire plus tard** : à regrouper avec la prochaine recompilation du téléphone.

## Critères de sortie

- Phase 0 : export web complet. Toutes les dépendances natives listées avec leur repli. CI verte.
- Phase 1 : AWAN s'installe et s'ouvre sous Windows. Données persistantes. Test de configuration de sécurité Electron en CI.
- Phase 2 : appairage par QR code. Synchro aller-retour des deux bases vérifiée sur émulateur et PC. Tests de conflits, de suppressions et d'exclusion de `finance.*`.
- Phase 3 : un réglage fait au studio apparaît sur le téléphone au démarrage suivant. Contrôle de contraste. Captures PC et téléphone (règle 7).
