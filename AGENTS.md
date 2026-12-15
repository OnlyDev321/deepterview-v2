# Agent Instructions

## Project Overview
- **Project:** Deepterview v2 — AI-Powered Mock Interview Platform
- **Stack:**
  - **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, i18next, `@mediapipe/tasks-vision` (browser-side Face HUD), Web Speech API
  - **Backend:** Java 17, Spring Boot 3.5.13, Spring Security, OAuth2 (Google/Kakao) + JWT, Spring Data JPA + QueryDSL, Spring AI 1.0.0 (OpenAI-compatible via SSU FactChat / BAZE Gateway), Apache PDFBox + POI (resume parsing)
  - **Database:** MySQL 8.0
  - **Deployment:** Frontend on Vercel, Backend + MySQL on Railway
- **Key Directories:**
  - `frontend/` — React + Vite SPA
  - `backend/` — Spring Boot Gradle project (`backend/src/main`)

## Common Commands
- **Backend Build:** `cd backend && ./gradlew bootJar`
- **Frontend Dev:** `cd frontend && npm run dev`
- **Frontend Build (Typecheck + Vite):** `cd frontend && npm run build`
- **Frontend Lint:** `cd frontend && npm run lint`

## Engineering Conventions
- **Secrets:** Never hardcode API keys, OAuth secrets, or DB passwords in committed files (`application.yml`, `.ai/*`, `frontend/`). Always read secrets from environment variables.
- **Keep changes minimal, focused, and verified** with real command output before claiming completion.
- **Do not modify files outside your assigned scope** in `.ai/TASK.md`.
- **Backwards-compatible DTOs:** Optional fields like `nonverbalMetrics` must remain nullable so interviews work even when a user has no camera or denies camera permission.
- **Emotion Enum Contract:** Backend `Emotion` enum values are `NEUTRAL`, `HAPPY`, `SURPRISE`, `SAD`, `FEAR`, `DISGUST`, `ANGRY` (note: `SURPRISE`, never `SURPRISED`).

---

## Shared Workspace Protocol (`.ai/`)

This project uses local Markdown files in `.ai/` (gitignored) as shared working memory across coding agents (**Antigravity**, **Claude Code**, **Codex**, **OpenCode**).

1. **Read Before Acting:** Before starting non-trivial work, read:
   - `.ai/PLAN.md` — architecture, scope, API contracts, and locked design decisions.
   - `.ai/TASK.md` — active task breakdown, owners, and owned files.
   - `.ai/HANDOFF.md` — recent progress, blockers, and failed attempts to avoid repeating.
2. **Single-Writer Rule for `.ai/TASK.md`:**
   - **Multi-agent mode (Coordinator + Workers):** Only the **Coordinator / Mainflow (Antigravity)** may edit `.ai/TASK.md` or mark tasks `[x]` after verifying diffs and running real checks. Delegated workers (`Codex`, `OpenCode`, etc.) must treat `.ai/TASK.md` as **read-only** and report their status, changed files, and verification results back to the Coordinator.
   - **Standalone mode (single agent):** Update `.ai/TASK.md` and `.ai/HANDOFF.md` before ending the session or handing off to another agent.
3. **Disjoint File Ownership:** Never let two concurrent agents edit the same file at the same time.

---

## Living Architecture Diagram (`docs/architecture.html`)

This project maintains a committed, self-contained **5-Tab Living Architecture Atlas** at `docs/architecture.html` (generated via `diagram-design` / `type-architecture-atlas.md` in `frontend-design-pack`, styled with Deepterview's dark brand palette `#111417` / `#cebdff` / `#7bd0ff`) covering **Overview**, **Frontend**, **Backend**, **Database** (core 5-table physical schema + full 17-table catalog), and **Cloud & Config** (deployment topology + secret-redacted env vars & runtime config).

1. **Automatic Update Trigger (Architectural Drift Gate):**
   - **Update the affected tab(s) in `docs/architecture.html` automatically when:**
     - **Overview:** Top-level services, boundaries, custom domains, or external integrations are added, removed, or rewired.
     - **Frontend:** Major routes/layouts, client state/storage engines (`IndexedDB`, `dashboardCache`), or media/voice/AI pipelines change.
     - **Backend:** Domain modules, REST route groups, security/OAuth2/JWT filter flow, or AI/TTS gateways change.
     - **Database:** JPA tables, core columns/FKs, composite indexes, or HikariCP/MySQL engine settings change.
     - **Cloud & Config:** Deployment topology, `Dockerfile` JVM flags, env vars, `vercel.json` headers/rewrites, Railway volumes, or DNS change.
     - Architectural direction changes in `.ai/PLAN.md` (*Architecture & Approach* or *Decision Log*).
   - **Do NOT update for:** small bugfixes, UI/CSS tweaks, tests, copy edits, or internal refactors within an existing module.
2. **Generation, Security & Validation Rules:**
   - Keep each tab's SVG within its complexity budget (≤9 nodes for Architecture, ≤5 core tables for physical DB schema + full table catalog, ≤6 infra nodes for Deployment) with unique per-tab SVG ID prefixes (`dt-ov-*`, `dt-fe-*`, `dt-be-*`, `dt-db-*`, `dt-cl-*`).
   - **Secret Redaction (Hard Rule):** Never write real API keys, JWT secrets, OAuth client secrets, or database passwords into `docs/architecture.html` (enforced by `self_check.py`'s Secret Leak Guard).
   - Preserve the established Deepterview dark editorial palette (`#111417` paper, `#191c1f` surface, `#e1e2e7` ink, `#cbc3d7` muted, `#cebdff` focal accent, `#7bd0ff` API link) — skip the interactive Style Guide Gate pause unless the user explicitly asks to change branding.
   - Verify HTML, canonical `<script data-diagram-tabs>`, Secret Leak Guard, and per-SVG geometry with `diagram-design`'s `scripts/self_check.py` and `scripts/verify_geometry.py`, then update `Active Tabs` and `Last synced` in `.ai/PLAN.md`.
3. **Single-Writer Rule:**
   - In multi-agent mode, only the **Coordinator / Mainflow (Antigravity)** may edit `docs/architecture.html`, `.ai/TASK.md`, shared wiring files, or run `git commit` / `git push`. Delegated workers must not edit `docs/architecture.html` directly; include an `Architecture impact` note (naming affected tabs) in the final report when a change crosses the drift gate.
4. **Interactive Editing via FigJam (On-Demand):**
   - When the user wants to drag-and-drop edit or brainstorm visually (and the host has Figma MCP), prefer **FigJam** (`figma-generate-diagram` + `figma-use-figjam`) and save the board URL in `.ai/PLAN.md` (`FigJam Board (optional)`).
   - FigJam edits do **not** sync automatically in the background; when the user asks to sync from FigJam, read the saved board with `get_figjam` and update `docs/architecture.html` (and `.ai/PLAN.md` if architecture decisions changed).
