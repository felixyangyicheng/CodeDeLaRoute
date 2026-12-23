# Code de la Route — Application d'entraînement

**🇫🇷 Français** | [🇬🇧 English](#english) | [🇨🇳 中文](#chinese)

---

Application web progressive (PWA) d'entraînement au Code de la Route français, couvrant les épreuves théoriques Auto (ETG) et Moto (ETM). Questions à choix unique et multiple, mode examen chronométré, suivi de progression et support hors-ligne.

## Fonctionnalités

- **🎮 Mode Quiz** — Quiz aléatoires de 5 à 80 questions, filtrables par catégorie et type de véhicule
- **⏱️ Mode Examen** — Simulation fidèle de l'ETG officiel : 40 questions, 30 minutes, 20s par question avec barre de progression, auto-avance si temps écoulé, seuil ADMIS/NON ADMIS à 35/40 (5 fautes max). Questions réparties selon les 10 thèmes officiels
- **📚 Mode Termes** — Exercices ciblés par termes du Code (Vitesse, Priorité, Dépassement, Alcool, etc.). Extraction automatique de 30 termes-clés avec compteur de questions disponibles
- **📖 Mode Étude** — Parcours libre des questions avec réponses et explications toujours visibles. Filtres par catégorie, difficulté et véhicule
- **🏍️ Double véhicule** — Questions distinctes pour le permis Auto (ETG) et Moto (ETM), avec sélecteur intégré
- **🏷️ 10 thèmes ETG officiels** — Mapping automatique des 28 catégories vers les 10 thèmes de l'examen réel (L, C, R, M, D, P, N, E, S, U)
- **🔀 Variantes intelligentes** — Chaque question est déclinée en jusqu'à 5 variantes via 5 stratégies algorithmiques (permutation d'options, négation, substitution de distracteurs, inversion de rôle, perturbation numérique). Le pool effectif dépasse 1400 questions
- **🖼️ Images contextuelles** — 27 images **auto-hébergées** (`wwwroot/img/`, 1,3 Mo) : panneaux officiels (Wikimedia Commons, domaine public) et photos de situations. Fini les liens morts : 11 URLs Unsplash/Wikimedia externes étaient déjà 404 en ligne, toutes remplacées et téléchargées — les images sont désormais disponibles hors-ligne via le Service Worker
- **🎬 Simulation 3D** — Scènes Three.js animées par thème (rond-point, carrefour, feux, passage piéton, vitesse, inter-files, pluie/nuit), caméra pilotable, panneau repliable dans le quiz + bannière d'accueil
- **📊 Statistiques** — Historique détaillé, score moyen, progression par catégorie, meilleur score, temps total. Stockage local (localStorage)
- **📱 PWA** — Installable sur mobile/desktop, fonctionnement hors-ligne, manifeste, service worker avec cache du shell applicatif et des données

## Stack technique

| Composant | Technologie |
|-----------|-------------|
| Framework | .NET 11 Blazor WebAssembly (CoreCLR) |
| UI | MudBlazor 9.4 + QuickGrid |
| Dev Server | Gateway (ex-DevServer) |
| Données | JSON statique chargé via HttpClient |
| Stockage | localStorage (statistiques) |
| Cache | Service Worker (PWA) |
| Images | 27 fichiers auto-hébergés `wwwroot/img/` (Commons panneaux domaine public + photos), préchargés par le SW |
| 3D | Three.js r188 (auto-hébergé, MIT) — scènes procédurales animées |

## Lancement

```bash
cd CodeDeLaRoute
dotnet run
```

L'application s'ouvre sur `https://localhost:5001`.

## Structure du projet

```
CodeDeLaRoute/
├── Models/
│   └── Question.cs              # Modèles : Question, QuizResult, EtgThemes, TermesGlossaire
├── Services/
│   ├── QuestionService.cs        # Chargement JSON, cache, quiz par catégorie/terme/thème
│   ├── QuestionVariantService.cs # 5 stratégies de génération de variantes
│   └── StatisticsService.cs      # Persistance et calcul des statistiques
├── Pages/
│   ├── Home.razor                # Accueil avec sélecteur Auto/Moto, catégories, Examen Blanc
│   ├── Quiz.razor                # Quiz + mode examen ETG + quiz par termes
│   ├── Termes.razor              # Exercices par termes (30 termes-clés)
│   ├── Study.razor               # Mode étude avec filtres
│   └── Statistics.razor          # Tableau de bord statistique (QuickGrid)
├── Components/
│   └── StatCard.razor            # Carte de statistique réutilisable
├── Layout/
│   ├── MainLayout.razor          # Layout principal (AppBar + Drawer)
│   └── NavMenu.razor             # Menu de navigation
├── wwwroot/
│   ├── data/
│   │   ├── questions.json                    # 80 questions Auto
│   │   ├── questions_moto.json               # 60 questions Moto
│   │   ├── questions_auto_supplement.json    # +80 questions Auto
│   │   └── questions_moto_supplement.json    # +70 questions Moto
│   ├── favicon.svg               # Icône SVG (volant aux couleurs du thème)
│   ├── manifest.json             # Manifeste PWA
│   ├── service-worker.js         # Service Worker (cache offline)
│   └── index.html                # Page hôte avec enregistrement PWA
├── CodeDeLaRoute.Tests/          # Tests unitaires xUnit (46 tests : thèmes, variantes, JSON, stats)
└── Program.cs                    # Configuration DI et démarrage
```

## Banque de questions

| Type | Base | Supplément | Total | Avec variantes (×5) |
|------|------|------------|-------|---------------------|
| Auto | 80 | 80 | **160** | ~800 |
| Moto | 60 | 70 | **130** | ~650 |
| **Total** | **140** | **150** | **290** | **~1450** |

### Catégories couvertes

**Auto :** Signalisation, Priorité, Vitesse, Alcool et Stupéfiants, Stationnement, Éclairage, Sécurité, Croisement et Dépassement, Environnement, Piétons et Cyclistes, Premiers Secours, Permis à Points, Conditions Météo, Tunnels et Autoroutes, Distractions et Fatigue, Documents et Assurance, Signalisation temporaire, Passages à niveau.

**Moto :** Équipement, Maîtrise, Conduite, Sécurité, Mécanique, Permis, Passager, Vitesse, Assurance et Documents, Chargement et Bagages, Conditions Météo Moto, Circulation Interfile.

---

## English

Progressive Web App (PWA) for French driving theory test practice, covering both Car (ETG) and Motorcycle (ETM) exams. Single and multiple-choice questions, timed exam mode, progress tracking, and offline support.

### Features

- **🎮 Quiz Mode** — Random quizzes from 5 to 80 questions, filterable by category and vehicle type
- **⏱️ Exam Mode** — Faithful ETG simulation: 40 questions, 30 minutes, 20s per question with progress bar, auto-advance on timeout, PASS/FAIL threshold at 35/40 (max 5 errors). Questions distributed across the 10 official themes
- **📚 Terms Mode** — Targeted practice by driving terms (Speed, Priority, Overtaking, Alcohol, etc.). Auto-extraction of 30 key terms with available question counts
- **📖 Study Mode** — Browse questions with answers and explanations always visible
- **🏍️ Dual Vehicle** — Separate question banks for Car (ETG) and Motorcycle (ETM)
- **🏷️ 10 official ETG themes** — Auto-mapping of 28 categories to the 10 real exam themes (L, C, R, M, D, P, N, E, S, U)
- **🔀 Smart Variants** — Up to 5 variants per question via algorithmic strategies (option shuffle, negation, distractor swap, role inversion, numeric perturbation). Effective pool exceeds 1400 questions
- **🖼️ Contextual Images** — 27 **self-hosted** images (`wwwroot/img/`, 1.3 MB): official road signs (Wikimedia Commons, public domain) plus photos. 11 hotlinked Unsplash/Wikimedia URLs were already dead online — all replaced and vendored; images now work offline via the service worker
- **🎬 3D Simulation** — Themed Three.js animated scenes (roundabout, intersection, traffic lights, crosswalk, speed limits, lane filtering, rain/night streets) with draggable camera, collapsible panel in quiz + animated home banner
- **📊 Statistics** — Detailed history, average score, per-category progress, stored in localStorage
- **📱 PWA** — Installable, offline-capable with service worker caching

### Tech Stack

.NET 11 Blazor WASM (CoreCLR) · MudBlazor 9.4 · QuickGrid · Gateway (dev server) · Static JSON via HttpClient · localStorage · Service Worker · 27 self-hosted images (`wwwroot/img/`)

### Run

```bash
cd CodeDeLaRoute
dotnet run
```

---

## 中文

法国驾照理论考试练习的渐进式 Web 应用（PWA），覆盖汽车（ETG）和摩托车（ETM）两项考试。支持单选和多选题、限时考试模式、学习进度追踪和离线使用。

### 功能特性

- **🎮 测验模式** — 随机生成 5 到 80 道题目，可按分类和车辆类型筛选
- **⏱️ 考试模式** — 忠实模拟官方 ETG：40 题、30 分钟、每题 20 秒倒计时带进度条、超时自动跳转、ADMIS/NON ADMIS 阈值 35/40（最多 5 错）。题目按 10 个官方主题分布
- **📚 术语模式** — 按驾驶术语定向练习（速度、优先权、超车、酒精等）。自动提取 30 个关键术语并显示可用题数
- **📖 学习模式** — 自由浏览题目，答案和解析始终可见
- **🏍️ 双车辆模式** — 汽车（ETG）和摩托车（ETM）各自独立的题库，内置切换器
- **🏷️ 10 个官方 ETG 主题** — 28 个分类自动映射至真实考试的 10 个主题（L、C、R、M、D、P、N、E、S、U）
- **🔀 智能变体** — 每道题通过 5 种算法策略（选项乱序、否定式改问、干扰项替换、角色互换、数值扰动）生成最多 5 道变体题，有效题库超过 1400 道
- **🖼️ 情景图片** — **27 张本地托管图片**（`wwwroot/img/`，1.3 MB）：官方路标（Wikimedia Commons 公共领域）与场景照片。原先 11 个 Unsplash/Wikimedia 外链已在线失效，全部替换并本地化，离线也可显示（Service Worker 缓存）
- **🎬 3D 场景模拟** — Three.js 程序化动画场景按主题匹配考题（环岛、路口、红绿灯、人行横道、限速、摩托车穿插、雨夜街景），可拖拽旋转视角；测验内置可折叠 3D 面板，首页含 3D 动画横幅
- **📊 数据统计** — 详细历史记录、平均分、分类进度、最佳成绩，存储于 localStorage
- **📱 PWA 支持** — 可安装到桌面/手机，离线可用，Service Worker 缓存

### 技术栈

.NET 11 Blazor WASM (CoreCLR) · MudBlazor 9.4 · QuickGrid · Gateway（开发服务器）· 静态 JSON（HttpClient 加载）· localStorage · Service Worker · Wikimedia Commons + Unsplash

### 运行

```bash
cd CodeDeLaRoute
dotnet run
```

### 项目结构

```
CodeDeLaRoute/
├── Models/Question.cs           # 数据模型：题目、测验结果、EtgThemes、TermesGlossaire
├── Services/
│   ├── QuestionService.cs        # JSON 加载、缓存、分类/术语/主题筛选测验
│   ├── QuestionVariantService.cs # 5 种变体生成策略
│   └── StatisticsService.cs      # 统计数据持久化与计算
├── Pages/                        # Blazor 页面组件（含 Termes.razor 术语练习）
├── Components/StatCard.razor     # 可复用统计卡片
├── Layout/                       # 布局与导航
├── wwwroot/data/                 # JSON 题库文件（4 个）
├── CodeDeLaRoute.Tests/          # xUnit 单元测试（46 个：主题映射/变体策略/题库完整性/统计）
└── Program.cs                    # DI 注册与启动配置
```

### 题库规模

| 类型 | 基础题 | 补充题 | 合计 | 含变体 (×5) |
|------|--------|--------|------|-------------|
| 汽车 | 80 | 80 | **160** | ~800 |
| 摩托车 | 60 | 70 | **130** | ~650 |
| **总计** | **140** | **150** | **290** | **~1450** |

---
## 📝 Journal des modifications / Changelog / 改动日志

### v2.4.9 — Chasse aux performances, round 3 : démarrage, rendu, données, HTTP (2026-12-23)

Derniers points perf identifiés après v2.4.8, un commit chacun :

- 🔥 **P1 — Préchauffage à froid du pool de variantes** : l'accueil lance `QuestionService.WarmUpAsync` dès le premier rendu (et le pool moto au switch véhicule) ; l'expansion 290→~1450 (délais coopératifs, UI fluide) ne bloque plus la 1ʳᵉ navigation vers un quiz — mesuré : **143-178 ms** vers le quiz après préchauffage, contre plusieurs secondes de blocage auparavant
- ⏱️ **P2 — Composant `QuizTimer`** : la heartbeat (500 ms examen / 1 s entraînement) ne re-rend + re-diff plus la carte entière (texte, 4 boutons, panneau 3D, barres) deux fois par seconde — seuls les deux chips et la barre de question se mettent à jour ; les timeouts remontent en événements `OnQuestionTimeout`/`OnGlobalTimeout`. `StateHasChanged` explicite ajouté au renvoi auto au bout de 1,5 s (masqué auparavant par le re-render global du tick). Vérifié : auto-avance à 20 s en CDP + audit 33/33
- 🧬 **P3 — Désérialisation source-générée** (`AppJsonContext`) pour les 4 banques JSON : sous WASM, la réflexion STJ est dispropotionnellement lente ; le code généré compile le contrat (camelCase vérifié, énum string via attribut existant). Audit 33/33 confirme des banques identiques
- ✂️ **P4 — Micro-opt de rendu** : la page Termes ne re-trie plus 30 chips à chaque frame (la liste du service est déjà triée + mise en cache) et calcule les totaux en une passe `HashSet` ; le Quiz pré-parse le paramètre `termes` une fois par `OnParametersSet` au lieu de 5× `Split()` par frame. Sémantique étiquettes/compteurs revérifiée en headless
- 🌐 **P5 — En-têtes de cache Cloudflare** : le glob `/*.png` ne franchit pas les `/` → les sous-arbres `/img/*` et `/fonts/*` n'avaient aucune règle ; `/_content/*` ne couvrait que MudBlazor (le `QuickGrid.razor.js` lazy n'était pas épinglé) ; ajout immutable pour `.dat`/JSON à empreinte, 30 j pour images locales et polices

Régressions : 67/67 tests unitaires, audit navigation 33/33, smokes examen (auto-avance 20 s) / quiz complet / termes-compteurs / démarrage à chaud tous verts.

### v2.4.8 — Finitions iOS + sécurité du contenu des variantes (2026-12-23)

- 📱 **iOS standalone** — 16 `apple-touch-startup-image` (générées par `tools/_gen-ios-assets.py`, préchargées par le SW) : plus de flash blanc au lancement depuis l'écran d'accueil iOS ; icône `apple-touch-icon.png` opaque de taille pleine
- 🐛 **Bug latent corrigé au passage** : `icon-512.png` était référencé par le manifeste et index.html **mais n'a jamais existé dans le dépôt** (404 en production) — regénéré depuis le PNG 192px maître (en attendant un ré-export vectoriel)
- 🧠 **Qualité du contenu des variantes** :
  - nouvelle propriété par question **`"noVariants": true`** dans le JSON — exempte les questions fragiles (explication liée à une valeur/valeur précise) des 5 stratégies algorithmiques ; les variantes manuelles restent utilisées
  - les 3 stratégies sémantiquement risquées (**négation, inversion de rôle, perturbation numérique**) affichent désormais une **note honnête en tête d'explication** (« 🔀 … ») au lieu de resservir l'explication d'origine comme si de rien n'était
  - +3 tests de verrouillage (67/67) : exemption `noVariants`, variantes manuelles conservées, chaque variante risquée porte sa note et garde le texte d'origine en dessous

### v2.4.7 — Plan « 15 étapes » : offline réelle, robustesse, CI unifiée (2026-12-23)

Améliorations listées après v2.4.6, implémentées une par une (1 commit chacune) :

1. 🖼️ **Images 100 % locales** — 27 fichiers dans `wwwroot/img/` (1,3 Mo) ; 11 hotlinks Unsplash/Wikimedia **déjà morts en ligne** remplacés (panneaux B14 (50)/(80) retrouvés sur Commons, photos par frères de même catégorie). JSON réécrits en chemins relatifs → images enfin offline (le SW précache tout dorénavant)
2. 📄 **LICENSE** MIT ajoutée (le README pointait un fichier inexistant) + attribution des images
3. 🔤 **Inter auto-hébergée** — police variable woff2 latine (47 Ko) remplace la feuille Google Fonts bloquante (+ 2 preconnect supprimés), `font-display: swap`, offline
4. 🛡️ **ErrorBoundary** autour du rendu de page : une page qui plante affiche un panneau « Réessayer / Accueil » au lieu de tuer l'UI ; Recover automatique à la navigation
5. 🧊 **Préchauffage three.js** en `requestIdleCallback` après le boot → premier panneau 3D sans attendre les ~200 Ko de parsing (vérifié via resource timing)
6. 📚 **QuickGrid en chargement différé** (`BlazorWebAssemblyLazyLoad` + `Router.OnNavigateAsync`) — 72 Ko retirés du démarrage ; l'erreur classique (charger dans `OnInitializedAsync` = trop tard, la méthode de rendu entière JIT les types) est documentée dans le commit
7. ⏱️ **Préchargement de l'image suivante** (link rel=preload pendant la lecture de l'explication) — vérifié en CDP : l'image N+1 est en cache avant le clic « Suivante »
8. 🗂️ **Stratégie de sharding** de la banque de questions documentée dans `QuestionService` (découpage par thème ETG au-delà de 1 Mo/vehicle ; le parallélisme 2-fichiers suffit à 145 Ko)
9. ♿ **Vrais `<h1>` sur les 6 routes** — `FocusOnNavigate Selector="h1"` ne ciblait jusqu'ici aucun élément réel ; titres reformulés en `Typo.h1` à taille préservée + h1 screen-reader-only sur le quiz
10. ⏳ **Stopwatch monotone** pour les chronos examen — `DateTime.Now` pouvait sauter ±1 h au changement d'heure d'été en plein milieu d'une épreuve de 30 min
11. 📡 **404 ≠ panne réseau** : le supplément de questions absent reste silencieux, les vraies erreurs (5xx/réseau/JSON) sont journalisées au lieu d'être avalées
12. 🔀 **CI fusionnée** : `dotnet.yml` + `deploy-cloudflare.yml` → une seule chaîne (un build/test/publish, artefact, puis 2 jobs de déploiement parallèles) ≈ moitié du temps CI
13. 🏷️ **Version à source unique** : `<Version>` du csproj → `AppInfo.Version` lu par la puce de l'AppBar (la badge avait dérivé à « v1.0 » pendant des mois)
14. 🧪 **+3 tests bunit** verrouillant le correctif de pagination : 100 entrées ⇒ exactement 10 lignes + « Page 1 of 10 » ; piège documenté : QuickGrid exige le JSInterop Loose de bunit (import du module JS)
15. 🧮 **ForceEndQuiz** : dédup par HashSet d'ids au lieu du scan `Any()` O(n²)
16. 🚀 **Raccourcis PWA** — 4 entrées launcher/desktop dans le manifest (Examen Auto, Examen Moto, Quiz, Termes), url relatives compatibles racine + sous-chemin
17. 📴 **Bandeau hors-ligne** — écoute online/offline pontée vers le layout (DotNetObjectReference), bandeau ambre `role=alert` tant que déconnecté ; le cache + localStorage continuent de fonctionner
18. 🔔 **Snackbar « nouvelle version »** — `controllerchange` détecte la prise de contrôle d'un SW freshly-installé pendant une session ouverte → invitation « Recharger » (aucune nuisance à la 1ʳᵉ visite : base controller null) ; aller-retour API 9.4 documenté dans le commit

Régressions : 64/64 tests unitaires, audit navigation 33/33, smokes quiz/étude/thème/h1/preload/lazy tous verts, PWA offline revérifié sur le build publié.

### v2.4.6 — Thème clair/sombre globally switchable (2026-12-23) / 全局亮暗色主题切换

- 🌗 **Mode clair complet** — le `MudThemeProvider` était figé sur `IsDarkMode="true"` (la palette claire existait mais ne servait jamais). Déplacé dans `MainLayout` avec un **switch dans la barre d'app** (🌙/☀️) qui bascule toute l'application ; palette claire retravaillée (fonds slate-50/blancs, surfaces, dividers) dans `Services/Theme.cs`
- 💾 **Persistance & système** : préférence stockée dans `localStorage('cdlr_theme')`, **suit `prefers-color-scheme` au premier lancement** ; un script de boot dans `index.html` pose `html[data-theme]` avant le premier paint → l'écran « Chargement... » ne flash jamais de la mauvaise couleur, et rechargement restaure le thème choisi
- 🎨 **Couleurs dures → variables** : dégradés de titres (accueil + appbar) et fond du conteneur 3D suivent désormais `var(--mud-palette-*)` / `html[data-theme]` — vérifié en headless CDP : bg clair `rgb(248,250,252)` ↔ sombre `rgb(15,23,42)`, persisté, 0 exception (`tools/_cdp-theme-check.mjs`)
- 🔧 **Perf mineures** : `Question.ThemeCode` memoized par instance (fini le switch recalculé à chaque GroupBy d'examen) ; puce de version obsolète `v1.0` → `v2.4.6`. Note : `MudImage.LazyLoading` n'existe plus dans MudBlazor 9.4 (analyser MUD0002) — le lazy-loading natif est géré par le composant

### v2.4.5 — Gel Statistiques corrigé (pagination QuickGrid cassée) (2026-12-23)

- 🐛 **Gel à la bascule /termes → /statistics** — le `QuickGrid` de l'historique n'était pas relié à son `PaginationState` : les 100 lignes étaient rendues d'un coup (100 × MudChip + MudProgressCircular au lieu de 10), d'où 300-500 ms de rendu par visite et ~2 s au premier affichage. Mesuré par instrumentation CDP (profil : données seules — la navigation elle-même est à 4 ms)
- 🔧 **Fix** : `Pagination="@paginationState"` (+ paginateur enfin visible, tri/fonctionnels, vérifiés en headless) ; cellules tableau et barres de catégories en HTML/SVG statiques au lieu de composants MudBlazor (rendement ×3 mesuré : warm 390→130 ms en headless) ; `GetStatsAndHistoryAsync()` — une seule lecture localStorage au lieu de deux
- ⚡ **Optimisations générales (plan perf 1-6)** :
  - `QuestionService` : les 2 JSON de questions sont téléchargés **en parallèle** (1 RTT de moins au premier chargement) ; tirage aléatoire en **Fisher–Yates partiel** O(n) au lieu de `OrderBy(random).Take` O(n log n) ; pools de thèmes ETG et liste des catégories **mis en cache** par véhicule
  - `TermesGlossaire.ExtractTermes` : mots-clés **pré-minuscules une fois** au static ctor + boucle early-exit (fini les ~200 `ToLowerInvariant()` par question × 1450)
  - `Quiz.razor` : en mode entraînement, le timer passe de 500 ms → 1000 ms avec re-rendu **uniquement quand la seconde affichée change** (la page entière n'est plus diffée 2×/s pour une puce qui bouge 1×/s)
- 📱 **Service Worker réécrit** — chemins relatifs au scope (offline **cassé sur GitHub Pages /CodeDeLaRoute/** : les comparaisons absolues `/_framework/…` ne matchaient jamais) ; précache complet via `service-worker-assets.js` du build (sauf `.pdb`/`.map`) ; navigation network-first ; images externes (panneaux Wikimedia/Unsplash) et polices en **stale-while-revalidate**. Vérifié en headless : install → 97 entrées, **démarrage hors-ligne OK** (`transferSize: 0` sur tous les wasm), 0 erreur — `tools/_cdp-pwa-offline-test.mjs` + `_serve-publish.mjs`
- 🧰 Smoke tests CDP réparés (fichiers écrits en double-encodage : les marqueurs `Mode Étude`/`RÉSULTATS` ne pouvaient jamais matcher) ; le marker d'attente est paramétrable selon la cible
- 🧰 `tools/_cdp-stats-diag.mjs` / `_cdp-stats-final.mjs` / `_cdp-stats-paging.mjs` / `_cdp-quick-probe.mjs` : sonde de perf de transition + smoke test pagination/tri

### v2.4.3 — Performance de navigation (gels 10-50 s corrigés) (2026-12-23)

- ⚡ **Gels au changement de page** — audit de navigation headless (CDP) : les transitions SPA bloquaient le fil principal 30-50 s. Causes : `QuestionService` recalculait `SelectMany(Expand)` de toute la banque dans 6 méthodes, et `GetAvailableTermesAsync` ré-évaluait le getter non-memoïsé `Question.Termes` 30×1400 = 42 000 fois
- 🔧 **Fix** : cache paresseux de `Termes` par question ; cache du pool de variantes expansions par véhicule (`GetExpandedAsync`) partagé par tous les builders de quiz ; comptage des termes en une seule passe + cache. 45 s → 3-9 s en headless (matériel réel : instantané), 0 gel sur les 33 transitions de l'audit
- 🧰 `tools/cdp-navigation-audit.mjs` : 33 vérifications — 10 démarrages à froid, crawl SPA de tous les liens du menu (sortie d'examen minuteur actif incluse), history back/forward
- 🧪 +2 tests de non-régression (61 au total)

### v2.4.2 — Correction du gel Study (bug de closure Razor) (2026-12-23)

- 🐛 **Études gelées après un quiz/examen en cours** — le contenu enfant différé de `MudText` était rendu APRÈS la boucle `@for` : la variable de boucle `i` valait alors `Count` → `ArgumentOutOfRangeException` en rafale (tempête d'erreurs de rendu, UI bloquée). Capturé en direct via CDP/Edge headless. Correction : copies locales par itération (`optText`, `qNum`) dans `Study.razor` et `QuizResults.razor` (le numérotage `@(i+1)` du récapitulatif était silencieusement faux aussi)
- 🧰 **`tools/_cdp-*.mjs`** — 2 smoke tests navigateur headless (Edge via DevTools Protocol, Node ≥ 22) : examen → navigation Study (0 erreur de rendu) et parcours complet quiz → résultats → détail
- 🌐 Vérifié en production : parcours mini-quiz 5 questions (y compris questions à choix multiples), 0 exception, récap correct

### v2.4.1 — Feedback 3D & Mode Étude (2026-12-22)

- ✅ **Retour de réponse en 3D** : à la validation d'une réponse, un dôme pulsant survole le véhicule sujet de la scène — 🟢 vert = correct, 🔴 rouge = faute (`setOutcome()` JS + paramètre `Outcome` du composant `Scene3D`)
- 📖 **Mode Étude enrichi** : panneau « 🎬 Simulation 3D » repliable sur chaque question ayant une scène (remontage automatique par `@key` à la navigation)
- 🧹 4ᵉ copie de `GetCategoryIcon` supprimée (Study.razor → `CategoryIcons.Get`)

### v2.4 — Simulation 3D des scènes d'examen (Three.js) (2026-12-22)

- 🧊 **Three.js r188 auto-hébergé** (`wwwroot/lib/three/`, MIT) — fonctionne hors-ligne via le cache du Service Worker, aucune dépendance CDN au runtime
- 🎬 **7 scènes procédurales animées** (`wwwroot/js/three-scenes.js`) : rue urbaine (pluie / nuit / crépuscule), panneaux de vitesse avec anneau pulsant sur la valeur correcte, carrefour prioritaire (STOP vs Cédez), rond-point avec entrée en cédez-le-passage, feux tricolores + piéton, passage piéton où le véhicule cède, inter-files moto entre deux files
- 🧠 **Résolution automatique question → scène** (`Models/SceneResolver.cs`) : catégorie + termes du code + mots-clés + extraction de la limitation dans les options ; panneau repliable « 🎬 Simulation 3D » dans le quiz, scène d'accueil animée sur la page d'accueil
- 🖱️ **Caméra interactive** : glisser pour orbiter (souris + tactile), faces de panneaux en billboarding vers la caméra
- ♻️ **Cycle de vie WebGL propre** : import ES-module à la demande, `dispose()` complet (géométries, matériaux, textures, RAF, ResizeObserver), repli gracieux si WebGL indisponible
- 🧪 **+13 tests** `SceneResolverTests` (59 au total) ; build 0 warning / 0 erreur

### v2.3 — .NET 11 stable + robustesse (2026-12-22) / 稳定版升级与加固

- 🔄 **.NET 11 stable** — Paquets NuGet `11.0.0-preview.5` → `11.0.1` (WebAssembly, Gateway, QuickGrid), SDK 11.0.101
- 🐛 **Correctifs de compilation** : collisions de noms MudBlazor 9.4 ↔ QuickGrid (`PropertyColumn`/`TemplateColumn`/`Align`), binding `MudChipSet.SelectedValues` (`IReadOnlyCollection<string>`), attributs invalides (`Filter`, `MaxWidth`, `Tag*`, `MudPaper.OnClick`), escapement `\"` invalide dans Home.razor
- 🐛 **Bug de variantes** — La déduplication par texte seul supprimait les variantes « permutation d'options » et « substitution de distracteurs » (texte identique, options différentes) ; clé de dédup = texte + options
- 🧩 **Refactor** — `Components/QuizResults.razor` extrait de Quiz.razor (618 → ~400 lignes), `Models/CategoryIcons.cs` (3 implémentations dupliquées → 1), timers dédupliqués (`StartTimer()`), constantes d'examen unifiées dans `EtgThemes`, `async void` → `async Task`
- 🧪 **Tests unitaires** — Nouveau projet `CodeDeLaRoute.Tests` (xUnit, 46 tests) : mapping thématique ETG, intégrité des 4 fichiers JSON de questions, stratégies de variantes, statistiques localStorage ; exécutés dans les 2 workflows CI
- 🛡️ **JS interop** — `StatisticsService` : appels localStorage protégés par try/catch (BL0016), quota/privé/Navigation ignorés silencieusement
- 🛠️ **GitHub Pages réparé** — source Pages = branche `gh-pages` (legacy) : le workflow ne passe plus par `environment: github-pages`/`deploy-pages` (rejeté par les règles de protection) et pousse désormais les artefacts sur `gh-pages` avec `base href="/CodeDeLaRoute/"` (l'ancien build avait `base="/"`, l'app ne démarrait pas sur les project pages) ; `manifest.start_url` → `"./"` (compatible domaines racine et sous-chemins)

### v2.2 — Optimisations .NET 11 Preview 5 (2026-06-18)

- ⚡ **UseMonoRuntime=false** — Switches to CoreCLR WASM (replaces Mono): JIT/GC/async performance boost
- 🛡️ **CheckSdkVulnerabilities=true** — SDK vulnerability & EOL checks during build
- 🎯 **EqualityComparer\<T\>.Create** — QuestionVariantService: dedup O(n²) → O(1) via HashSet + key-selector
- 📊 **Single GroupBy** — StatisticsService: group categories once instead of twice
- 🎲 **Random.NextInteger\<T\>()** — 14 Random calls migrated to the new generic APIs
- 🧹 **using System.Net.Http.Json** — SDK auto-includes it; kept pending build verification

### v2.1 — Mode Exercices par Termes (2026-06-18)

- 🆕 **Page `/termes`** — Exercices ciblés par termes du Code de la Route
- 🆕 **30 termes-clés** extraits automatiquement : Vitesse, Priorité, Dépassement, Freinage/ABS, Alcool, Stupéfiants, Stationnement, Éclairage, Brouillard, Neige/Verglas, Pneus, Ceinture/Airbag, Angle mort, etc.
- 🆕 **Multi-sélection** de termes avec compteur de questions disponibles
- 🆕 **Exercices rapides** — 12 termes les plus fréquents en un clic (10 questions)
- 🆕 **Quiz par termes** — paramètre `termes` dans l'URL, bannière indicative dans le quiz
- 🆕 `TermesGlossaire` + `TermeDefinition` dans `Models/Question.cs`
- 🆕 `GetAvailableTermesAsync()`, `GetTermeQuizAsync()`, `GetMultiTermeQuizAsync()` dans `QuestionService`
- 🆕 Icônes pour les 9 nouvelles catégories (Signalisation temporaire, Circulation interfile, etc.)

### v2.0 — Alignement ETG Officiel + .NET 11 Preview 5 (2026-06-18)

- 🔄 **Mode Examen refondu** pour correspondre à l'ETG réel :
  - ⏱️ 30 minutes (au lieu de 40) · 🔢 40 questions fixé · ⏲️ 20s par question avec barre de progression
  - 🚀 Auto-avance si temps écoulé · ✅ Seuil ADMIS/NON ADMIS à 35/40
- 🏷️ **10 thèmes ETG officiels** — Mapping 28 catégories → thèmes L/C/R/M/D/P/N/E/S/U
- 📊 **Distribution thématique** — `GetExamQuizAsync()` respecte les quotas officiels (L=10, C=5, R=4, M=4, D=4, P=3, N=3, E=3, S=3, U=1)
- 🆕 **Bouton Examen Blanc** sur la page d'accueil
- 📦 **.NET 11 Preview 5** — Migration `DevServer` → `Gateway` + `QuickGrid` + `StaticWebAssetSpaFallbackEnabled`
- 🎯 **Quiz.razor** : `[SupplyParameterFromQuery]` remplace le parsing manuel des query strings
- 📊 **Statistics.razor** : `MudTable` → `QuickGrid` avec tri natif et pagination
- 🛠️ **gh-pages** : Correction structure Cloudflare Pages (aplatissement `wwwroot/`, placeholder boot résolu)

### v1.0 — Version initiale

- 🎮 Mode Quiz avec 290 questions de base (~1450 avec variantes)
- ⏱️ Mode Examen chronométré (40 min, 40 questions)
- 📖 Mode Étude avec filtres catégorie/difficulté
- 🏍️ Double véhicule Auto/Moto
- 🔀 Variantes intelligentes (5 stratégies algorithmiques)
- 📊 Statistiques avec localStorage
- 📱 PWA avec Service Worker
- 🌐 Trilingue FR/EN/CN

---

## Licence

MIT License — voir le fichier [LICENSE](LICENSE).
