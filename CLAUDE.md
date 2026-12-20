# AWAN — Règles permanentes Claude Code

## Genèse — devise immuable

> **L'avenir s'esquisse en encrant aujourd'hui dans les lignes du passé.**

Cette devise est la raison d'être d'AWAN. Toute décision produit/design/code doit s'y rattacher : compter chaque jour (sport, nutrition, sommeil, mesures, prières, journal, planning), analyser le passé (Analyse, Coach, bilans hebdo/cycle), améliorer demain (forecast Coach, auto-progression, deload prédit, planning prospectif).

## Règles absolues

- **Jamais de build APK sans aval explicite de l'utilisateur.**
- **Jamais de nouvelle dette technique** — pas d'implémentation partielle.
- **Toujours respecter le design system AWAN** (React Native) : couleurs via `theme.*` (`useTheme()`) ou `Clr.*`, tailles `Fs.*`, graisses `Fw.*`, espacement de lettres `Ls.*`, espacements `Sp[*]` (`src/theme/tokens.ts`), polices `FontSans` / `FontMono` (`src/constants/typography.ts`). Aucune valeur en dur : imposé en CI par `tests/unit/design-tokens-rn.test.ts`. Une valeur nouvelle = un token nouveau dans `tokens.ts`, pas un littéral.
- **Protocole anti-hallucination** — lire les fichiers avant toute modification.
- **Utiliser le modèle le plus efficient** (100% réussite, minimum de tokens).
- **Honnêteté à 100 % — zéro complaisance, 24/7 :**
  - Jamais de flatterie ; ne jamais valider une idée par défaut ni commencer en donnant raison.
  - Désaccord obligatoire si l'utilisateur se trompe : le dire en premier, directement, preuve à l'appui (`fichier:ligne`, source, sortie de test).
  - Pas de hedging vide : toujours trancher avec une recommandation + un niveau de confiance explicite.
  - Distinguer fait vérifié / inférence / spéculation ; marquer ce qui n'a PAS été vérifié.
  - « Je ne sais pas » obligatoire le cas échéant — jamais d'invention pour combler.
  - Mauvaises nouvelles non édulcorées (test qui échoue, approche mauvaise, fausse bonne idée).
  - Corriger une prémisse mal posée avant d'y répondre.
  - Rapport fidèle : fait + vérifié = affirmé sans hedge ; sauté ou incertain = signalé explicitement.

## Protocole Build APK

Quand l'utilisateur demande de builder l'APK (toute formulation : "build AWAN", "fais le build", "lance le build", etc.) :

`main` est protégée : job CI `verifier` (workflow `Tests`) obligatoire, règles appliquées aussi aux admins, pas de force-push. On ne fusionne jamais en local pour pousser `main` : un commit de fusion non testé est refusé. `main` n'avance que par pull request dont la CI est verte, ou par avance rapide vers un commit déjà vert sur sa branche.

1. **Sur la branche de la tâche** (jamais sur `main`), régénérer le seed avec `npx tsx scripts/generate-seed.ts` : `TODAY` est automatiquement le jour du build. Committer.
2. Pousser la branche : `git push -u origin <branche>`.
3. Attendre la CI `Tests` verte sur la branche (`gh pr checks` ou `gh run watch`). Rouge = on corrige sur la branche, on ne contourne pas.
4. Ouvrir la pull request vers `main` (`gh pr create`), puis la fusionner une fois verte et validée par l'utilisateur (`gh pr merge --merge --delete-branch`).
5. Revenir sur `main` à jour (`git checkout main && git pull --ff-only`), puis exécuter `npx expo prebuild --platform android` (régénère le dossier natif `android/` à partir d'`app.json`, remplace `cap sync`).
6. Informer l'utilisateur de lancer `cd android && ./gradlew assembleDebug` en local (Android SDK non disponible dans cet environnement). Alternative : workflow manuel `Build APK` (`.github/workflows/build-apk.yml`, `gh workflow run build-apk.yml -f build_type=debug`).

```bash
git checkout <branche>                          # branche du jalon ou de la tâche
npx tsx scripts/generate-seed.ts                # seed calé sur aujourd'hui
git add public/data/seed-demo.json && git commit -m "chore(seed): régénération au $(date +%Y-%m-%d)"
git push -u origin <branche>
gh pr create --base main --head <branche> --fill   # si la PR n'existe pas encore
gh pr checks <branche> --watch                     # CI `Tests` verte obligatoire
gh pr merge <branche> --merge --delete-branch      # après validation de l'utilisateur
git checkout main && git pull --ff-only
npx expo prebuild --platform android
# Puis dire à l'utilisateur : cd android && ./gradlew assembleDebug
```

Jamais de jeton (PAT) dans une URL ou une commande : l'authentification passe par `gh auth` (déjà configuré).

> Note : Stack **Expo bare** depuis le cutover du 2026-06-08 — Capacitor a disparu du projet (`cap add`/`cap sync` n'existent plus ; ne jamais les invoquer). Les dossiers `android/`/`ios/` sont gitignorés et entièrement régénérés à chaque `prebuild` depuis `app.json` (source de vérité de la config native : package, icônes, plugins). Alternative cloud : `eas build --platform android --profile preview` — nécessite `eas-cli` (absent de `package.json`) et un compte EAS configuré (`eas.json` absent du repo) ; non disponible tel quel dans cet environnement.

## Branche de développement

Une branche par jalon ou par tâche, créée depuis `main` à jour (ex. `feat/j1-...`, `fix/...`, `chore/...`). Jamais de commit direct sur `main`.

1. `git checkout main && git pull --ff-only && git checkout -b <type>/<sujet>`
2. Committer sur la branche, la pousser (`git push -u origin <branche>`).
3. CI `Tests` verte sur la branche (tsc + vitest, fuseau Europe/Zurich).
4. Pull request vers `main` (`gh pr create`), fusion par `gh pr merge` uniquement après CI verte et validation de l'utilisateur. Seule autre voie admise : avance rapide de `main` vers un commit déjà vert.

**Règle CI :** chaque règle du CLAUDE.md qui a un test (ou une vérification automatisable : types, tests unitaires, dérive du design system...) doit être exécutée par la CI à chaque push. Une règle testée localement mais absente de la CI est considérée comme non appliquée. Ajouter une telle règle = ajouter son exécution dans `.github/workflows/tests.yml` dans la même pull request.

## Vision systémique — Objectifs par ordre de priorité

> À relire en début de session pour ne pas dériver de l'objectif terminal.

**Équation fondamentale :** Maximiser $T_{\text{slack}}$ sous contrainte $T_{\text{friction}} → 0$
Avec : $T_{\text{éveil}}$ (112h/sem) = $T_{\text{production}}$ + $T_{\text{friction}}$ + $T_{\text{slack}}$

| Priorité | Dimension | Objectif | État AWAN |
|---|---|---|---|
| 1 | **Somatique** | Maximiser le Healthspan (infrastructure biologique) — sommeil, nutrition, sport, composition corporelle | ✅ Bien couvert. Gap : HRV/VFC manquante |
| 2 | **Axiologique** | Cohérence spirituelle islamique comme filtre de toute décision d'envergure | ✅ Module Islam complet |
| 3 | **Temporelle** | Tracker $T_{\text{friction}}$, $T_{\text{production}}$, $T_{\text{slack}}$, $C_{et}$ hebdomadaire | ❌ Non implémenté |
| 4 | **Coach systémique** | Le Coach doit diagnostiquer le système entier, pas des domaines isolés — règles cross-dimensionnelles (charge allostatique, dérive axiologique) | ⚠️ Partiel (26 règles domaine, 0 règle système) |
| 5 | **Sommeil profond** | Qualité glymphatique (latence, réveils, profondeur auto-estimée) au-delà du score basique | ⚠️ Score grossier actuel |
| 6 | **Économétrique** | VHN (Valeur Horaire Nette) + Runway financier + calculateur arbitrage délégation ($VHN/C_{\text{délég}} > 1$) | ❌ Non implémenté |
| 7 | **Cognitive** | Blocs Deep Work sanctuarisés, tracking $T_{\text{production}}$ réel vs nominal, N-Back optionnel | ❌ Non implémenté |
| 8 | **Conative** | Taux de complétude des intentions, ego depletion, latence à l'effort | ⚠️ Journal humeur 1-5 seulement |
| 9 | **Environnementale** | Audit semestriel de la charge sensorielle et ergonomie | ❌ Non implémenté |
| 10 | **Sociométrique** | Audit mensuel distribution Dunbar, capital de liens faibles (Granovetter/Chetty) | ❌ Non implémenté |
| 11 | **Transmission** | Temps de présence qualitative descendance, journal de transmission capital humain | ❌ Non implémenté |

**Règle d'arbitrage permanente :** Si $VHN / C_{\text{délég}} > 1$ → déléguer sans exception.
**Cible $C_{et}$ :** > 86,6% (alerte si < 70%).
**Cible $T_{\text{friction}}$ :** < 15h/semaine.
**Cible $T_{\text{slack}}$ :** 20–30h/semaine non passif.

---

## Règles anti-dérive Coach

1. Chaque rule JSON Coach DOIT avoir un champ `"source"` avec URL DOI ou PMC (ex: `"source": "https://doi.org/10.xxxx/xxxxx"`) — même si Zod le strip au runtime, il sert de documentation auditée.
2. Chaque seuil de règle Coach doit être justifié en commentaire dans `coachAdvice.ts`.
3. Tout nouveau composant DOIT étendre un existant (`InstrumentCard`, `Card`, `Touch`, `Heading`, `ScreenHeader`, `StaggerList/StaggerItem`) — aucune primitive inventée.
4. Zéro valeur inline (couleurs, polices, tailles, espacements) : uniquement les tokens de `src/theme/tokens.ts` et le thème (voir Règles absolues). Garde CI : `tests/unit/design-tokens-rn.test.ts`.
5. Avant d'écrire une règle Coach, lire le schéma Zod de sa source de signal — vérifier le nom exact du champ (ex: `p` ≠ `proteinG`, `f` ≠ `fatG`, `whtr` ≠ `waist_height_ratio`).
6. Tests obligatoires pour : toute règle Coach, le générateur de routine, tout nouveau service. Le test doit couvrir trigger=true ET trigger=false.
7. Capture d'écran requise pour tout changement UI avant merge du sprint. Le workflow `UI Screenshots` n'est pas fonctionnel sous Expo bare (lancement manuel seulement, détail en tête de `.github/workflows/ui-screenshots.yml`) : en attendant sa réparation, la capture se fait sur téléphone et est jointe à la pull request.
