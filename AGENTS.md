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
