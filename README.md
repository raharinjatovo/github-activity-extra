# 🐙 GitHub Activity CLI — Clean Architecture

## Structure du projet

```
github-activity-clean/
│
├── src/
│   ├── main.js                          ← Point d'entrée (5 lignes)
│   │
│   ├── domain/                          ← CŒUR — aucune dépendance externe
│   │   ├── entities/
│   │   │   └── GitHubEvent.js           ← Entité abstraite de base
│   │   ├── events/
│   │   │   └── index.js                 ← 14 sous-classes + EventFactory
│   │   └── ports/
│   │       ├── IActivityRepository.js   ← Contrat pour l'infra
│   │       └── IRenderer.js             ← Contrat pour la présentation
│   │
│   ├── application/                     ← Use Cases — orchestre le domain
│   │   ├── usecases/
│   │   │   └── GetUserActivityUseCase.js
│   │   └── dto/
│   │       └── ActivityResultDto.js
│   │
│   ├── infrastructure/                  ← Détails techniques (HTTP, API)
│   │   ├── http/
│   │   │   └── HttpClient.js            ← HttpClient abstrait + NativeHttpsClient
│   │   └── github/
│   │       └── GitHubActivityRepository.js ← Implémente IActivityRepository
│   │
│   └── presentation/                    ← Affichage terminal
│       ├── renderer/
│       │   ├── ColorPalette.js
│       │   └── TerminalRenderer.js      ← Implémente IRenderer
│       └── cli/
│           └── CliController.js         ← Parse args, orchestre la présentation
│
├── config/
│   └── container.js                     ← Composition Root (injection de dépendances)
│
└── tests/
    ├── helpers.js                       ← Mini framework de test sans dépendances
    ├── run-all.js                       ← Runner par couche
    └── unit/
        ├── domain/
        ├── application/
        ├── infrastructure/
        └── presentation/
```

## Les 4 couches de la Clean Architecture

```
┌─────────────────────────────────────────┐
│             PRESENTATION                │  ← Terminal, affichage
│     CliController, TerminalRenderer     │
├─────────────────────────────────────────┤
│             APPLICATION                 │  ← Use Cases, DTOs
│        GetUserActivityUseCase           │
├─────────────────────────────────────────┤
│              DOMAIN  ★                  │  ← Règles métier pures
│     GitHubEvent, Ports, EventFactory    │
├─────────────────────────────────────────┤
│           INFRASTRUCTURE                │  ← HTTP, API GitHub
│  NativeHttpsClient, GitHubActivityRepo  │
└─────────────────────────────────────────┘

Règle d'or : les dépendances ne pointent QUE vers l'intérieur.
Infrastructure → Application → Domain ✅
Domain → Infrastructure ❌ (jamais)
```

## Utilisation

```bash
node src/main.js torvalds
node src/main.js kamranahmedse
```

## Tests

```bash
node tests/run-all.js
```
