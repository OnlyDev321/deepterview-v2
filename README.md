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

### Production URLs

- Frontend: [https://deepterview.me](https://deepterview.me)
- `www` redirects to the frontend with HTTP 308: [https://www.deepterview.me](https://www.deepterview.me)
- API: [https://api.deepterview.me](https://api.deepterview.me)
- Privacy Policy: [https://deepterview.me/privacy-policy.html](https://deepterview.me/privacy-policy.html)
- Terms of Service: [https://deepterview.me/terms-of-service.html](https://deepterview.me/terms-of-service.html)
- Google OAuth: External audience, **In production**; the current sign-in requests basic profile/email identity data.

The domain was registered through the GitHub Student Pack. Vercel and Railway provide HTTPS for the frontend and API hosts.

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

`VITE_*` variables are bundled into the browser and are public; do not put API keys or other secrets in them. The production Vercel environment uses `VITE_API_URL=https://api.deepterview.me`. This value is configured in Vercel, not in `vercel.json`.

## Configuration

The tracked `backend/src/main/resources/application.yml` contains non-secret defaults and reads credentials from environment variables. `backend/application-secret.yml` is optional and ignored by Git (and excluded from packaged JARs and Docker builds); never commit it or a real `.env` file. Never place `GOOGLE_CLIENT_SECRET`, `LLM_API_KEY`, or `JWT_SECRET` in `frontend/.env` or any `VITE_*` variable.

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
| `OAUTH2_REDIRECT_SUCCESS_URL` | Frontend OAuth callback route (`/oauth2/success`) |

Railway supplies `PORT`; the backend listens on that port. Production uses `CORS_ALLOWED_ORIGINS=https://deepterview.me,https://www.deepterview.me,https://deepterview-v2.vercel.app,https://*.vercel.app,http://localhost:5173` and `VITE_API_URL=https://api.deepterview.me`.

### Google OAuth Setup (Local & Production)

The Google sign-in flow starts at `<backend>/oauth2/authorization/google`, completes Google's callback at `<backend>/login/oauth2/code/google`, and redirects the browser to `<frontend>/oauth2/success?code=<one-time-code>`. The frontend then exchanges that short-lived, single-use code for JWT tokens via `POST /api/v1/auth/oauth2/exchange` (no bearer or refresh tokens are placed in URLs).

1. **Google Cloud Console (OAuth 2.0 Client)**
   - Create an OAuth 2.0 Client ID of type **Web application**.
   - Add the authorized JavaScript origin `https://deepterview.me`.
   - Add **Authorized redirect URIs**:
     - Local: `http://localhost:8080/login/oauth2/code/google`
     - Production (Railway): `https://api.deepterview.me/login/oauth2/code/google`
   - This project uses the **External** audience and is **In production**, so any Google Account can authorize sign-in. If you switch back to **Testing**, only accounts listed under **Audience / Test users** can authorize the app.
   - The current profile/email sign-in does not require OAuth app verification. Google may require verification if you add sensitive or restricted scopes, upload a logo, or expand the authorized-domain configuration.
   - In **Branding**, use `https://deepterview.me` as the homepage, `https://deepterview.me/privacy-policy.html` as the privacy policy, and `https://deepterview.me/terms-of-service.html` as the terms of service. The production homepage links to both policies.
2. **Local Backend (`backend/application-secret.yml` or environment variables)**
   - Keep `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `JWT_SECRET`, and `LLM_API_KEY` on the backend only (either in gitignored `backend/application-secret.yml` or in shell/IDE env vars).
   - Local defaults in `application.yml` already use:
     - `GOOGLE_REDIRECT_URI=http://localhost:8080/login/oauth2/code/google`
     - `OAUTH2_REDIRECT_SUCCESS_URL=http://localhost:5173/oauth2/success`
     - `CORS_ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173`
3. **Production (Railway Backend Variables)**
   ```dotenv
   GOOGLE_CLIENT_ID=<your-google-client-id>
   GOOGLE_CLIENT_SECRET=<your-google-client-secret>
   GOOGLE_REDIRECT_URI=https://api.deepterview.me/login/oauth2/code/google
   OAUTH2_REDIRECT_SUCCESS_URL=https://deepterview.me/oauth2/success
   CORS_ALLOWED_ORIGINS=https://deepterview.me,https://www.deepterview.me,https://deepterview-v2.vercel.app,https://*.vercel.app,http://localhost:5173
   ```
   *(Also set `JWT_SECRET`, `LLM_API_KEY`, and `SPRING_DATASOURCE_*` in Railway variables.)*
4. **Production (Vercel Frontend Environment Variables)**
   ```dotenv
   VITE_API_URL=https://api.deepterview.me
   ```
   *(Do not add `GOOGLE_CLIENT_SECRET`, `LLM_API_KEY`, or `JWT_SECRET` to Vercel `VITE_*` variables or `frontend/.env`.)*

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
