# Architecture

```mermaid
flowchart LR
  subgraph Issuers
    IC[Issuer Console] -->|Ed25519 sign| REG[(Hash-chained registry)]
  end
  subgraph Channels
    W[Web chat] & TG[Telegram] & SMS[SMS] & USSD[USSD] & X[X bot]
  end
  Channels --> GW[Gateway /api]
  GW --> L1{Layer 1: provenance}
  L1 -->|exact / near-duplicate / code| REG
  L1 -->|no proof| L2{Layer 2: claim matching}
  L2 --> FC[(Fact-check archive)]
  L2 -->|abstain| L3[Layer 3: triage queue]
  L3 --> R[Fact-checker console]
  R -->|approved verdict| FC
  R -->|approved reply| X
  GW -->|answer on the same channel| Channels
```

All three layers run in one Node.js process (`src/lib/tabbat.ts`). State is a JSON store (`src/lib/store.ts`) behind a narrow interface, replaceable with PostgreSQL. The browser verifier re-implements canonical JSON, SHA-256 and Ed25519 checks independently of the server.
