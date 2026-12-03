# Deepterview

AI-powered mock interview coaching platform. Candidates answer role-specific questions, review feedback, and practice their interview delivery.

Project reports, architecture documents, user research, and demonstration materials are available in the [Deepterview Google Drive folder](https://drive.google.com/drive/folders/1mIzhMe4bBJniTUIB2HWAmJ3Xe51uxID5?usp=sharing).

## Features

- Interview sessions with generated questions and follow-ups.
- STAR and LLM feedback in Korean, English, and Vietnamese.
- Speech pace and filler-word metrics calculated in the Java backend from the submitted transcript.
- Optional browser-side face analysis with a small nonverbal summary sent to the backend. Camera access is not required to complete an interview.
- Session reports, resume parsing, and OAuth2 sign-in.

## Architecture

```text
React + Vite (Vercel)
        │ HTTPS API
        ▼
Spring Boot (Railway) ─── MySQL (Railway)
        │
        └── SSU FactChat / BAZE Gateway (OpenAI-compatible API)
```

Face analysis runs in the browser with MediaPipe. Interview video is not uploaded or stored. Speech metrics are computed by the Java backend; LLM question generation and coaching use the configured FactChat model.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router, i18next, MediaPipe Tasks Vision, Web Speech API.
- **Backend:** Java 17, Spring Boot 3.5, Spring Security, OAuth2, JWT, Spring Data JPA, QueryDSL, Spring AI, PDFBox, Apache POI.
- **Database:** MySQL 8.0.
- **Hosting:** Vercel for the frontend; Railway for the backend and MySQL.

## Local Development

### Backend and MySQL

Run MySQL 8.0 separately and create the `deepterview` database. The backend defaults to `localhost:3306`, database user `root`, and an empty password; set `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, and `SPRING_DATASOURCE_PASSWORD` in your shell or IDE run configuration when your local setup differs.

Set `JWT_SECRET` to a local-only value of at least 32 bytes. Add `LLM_API_KEY` to enable FactChat requests, and configure OAuth provider credentials if you want to test Google or Kakao sign-in. Start the backend with:

```sh
cd backend
./gradlew bootRun
```

The API is available at `http://localhost:8080`.

### Frontend

```sh
cd frontend
npm ci
npm run dev
```

For local API calls, copy `frontend/.env.example` to `frontend/.env`:

```dotenv
VITE_API_URL=http://localhost:8080
```

`VITE_*` variables are bundled into the browser and are public; do not put API keys or other secrets in them. For deployment, set `VITE_API_URL` in the Vercel project's environment variables to the Railway backend URL. This value is configured in Vercel, not in `vercel.json`.

## Configuration

The tracked `backend/src/main/resources/application.yml` contains non-secret defaults and reads credentials from environment variables. `application-secret.yml` is optional and ignored by Git; never commit it or a real `.env` file.

| Variable | Purpose |
| --- | --- |
| `SPRING_DATASOURCE_URL` | MySQL JDBC URL |
| `SPRING_DATASOURCE_USERNAME` | Database user |
| `SPRING_DATASOURCE_PASSWORD` | Database password |
| `JWT_SECRET` | JWT signing secret (at least 32 bytes) |
| `LLM_API_KEY` | SSU FactChat / BAZE API key |
| `LLM_BASE_URL` | FactChat gateway base URL; defaults to the verified gateway |
| `LLM_MODEL` | Chat model; defaults to `claude-haiku-5-5` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated frontend origins |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google OAuth2 settings |
| `KAKAO_CLIENT_ID`, `KAKAO_CLIENT_SECRET`, `KAKAO_REDIRECT_URI` | Kakao OAuth2 settings |
| `OAUTH2_REDIRECT_SUCCESS_URL` | Frontend OAuth success route |

Railway supplies `PORT`; the backend listens on that port. Set the deployed Vercel URL in `CORS_ALLOWED_ORIGINS`, and set the Railway API origin as Vercel's `VITE_API_URL`.

## Verification

```sh
cd backend && ./gradlew bootJar
cd frontend && npm run build
cd frontend && npm run lint
```

## Project Structure

```text
backend/       Spring Boot API and Railway Dockerfile
frontend/      React/Vite SPA and Vercel rewrite configuration
```

## Team

Capstone Design Team — Deepterview

| Name | Role |
| --- | --- |
| 배현우 | Team Leader, Backend Developer |
| 김선민 | Backend Developer |
| 이주은 | Frontend Developer, Documentation |
| 트란트룽하우 | Frontend Developer |

## License

Academic capstone project. For educational and research purposes.
