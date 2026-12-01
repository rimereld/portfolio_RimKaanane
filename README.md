# Rim Kaanane — Portfolio (Spring Boot + Angular)

Click my head, open my brain, explore a project in each region.

- **frontend/** — Angular 22 + three.js. The 3D avatar, the textured brain, the region index, project panels, education, more projects and a contact form.
- **backend/** — Spring Boot 3.5 (Java 21). Serves the portfolio content as JSON, stores contact messages in H2, and serves the built Angular app.

```
frontend (Angular)  ──GET /api/portfolio──▶  backend (Spring Boot) ── portfolio.json
                    ──POST /api/contact───▶                       ── H2 (./data)
```

## Run it in development

Requirements: Java 21, Maven 3.9+, Node 22+.

```bash
# terminal 1 — API on :8080
cd backend
mvn spring-boot:run

# terminal 2 — Angular on :4200 (proxies /api to :8080)
cd frontend
npm install
npm start
```

Open http://localhost:4200.

No Java at hand? `cd frontend && npm run mock` runs a small Node stand-in for the API on :8080 using the same `portfolio.json`.

## Build one jar

```bash
./build.sh          # macOS / Linux
./build.ps1         # Windows PowerShell
java -jar backend/target/portfolio-1.0.0.jar
```

Open http://localhost:8080 — Spring Boot serves the Angular app and the API together.

## Docker

```bash
docker build -t rim-portfolio .
docker run -p 8080:8080 -v portfolio-data:/app/data -e APP_ADMIN_TOKEN=change-me rim-portfolio
```

Works as-is on Render, Railway, Fly.io or any host that runs a Dockerfile (`PORT` is honoured).

## Edit the content

Everything you read on the site is in **`backend/src/main/resources/portfolio.json`**: profile, the six brain regions (title, tag, summary, bullets, stats, note, colour), education, extra projects. Restart the backend after editing. To use a file outside the jar: `APP_CONTENT=file:/path/portfolio.json`.

Add a CV download by setting `profile.cvUrl` (e.g. put `cv.pdf` in `frontend/public/` and set `"cvUrl": "cv.pdf"`).

The region keys (`frontal`, `parietal`, `temporal`, `brainstem`, `cerebellum`, `occipital`) are tied to the brain mesh: `regionAt()` in `frontend/src/app/brain-explorer/brain-scene.ts` decides which vertices belong to which key. Keep the keys, change everything else freely.

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/portfolio` | All content |
| GET | `/api/regions` / `/api/regions/{key}` | One region, 404 if unknown |
| POST | `/api/contact` | `{name, email, message}` → 201; 400 with `{errors:{field:msg}}` |
| GET | `/api/admin/messages` | Header `X-Admin-Token`; only enabled when `APP_ADMIN_TOKEN` is set |
| GET | `/actuator/health` | Health check |

## Configuration (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | 8080 | HTTP port |
| `APP_ADMIN_TOKEN` | *(empty: inbox disabled)* | Read contact messages |
| `APP_CORS_ORIGINS` | `http://localhost:4200` | Only needed if the front end is hosted elsewhere (comma-separated) |
| `DATABASE_URL` / `DATABASE_USER` / `DATABASE_PASSWORD` | H2 file in `./data` | Switch to Postgres by setting these and adding the `postgresql` driver to `pom.xml` |
| `APP_CONTENT` | `classpath:portfolio.json` | Content file |

Hosting the Angular build separately (e.g. Vercel)? Set `apiUrl` in `frontend/src/environments/environment.ts` to the API URL and add the site's origin to `APP_CORS_ORIGINS`.

## 3D assets

In `frontend/public/models/`: `avatar.glb` (the image-to-3D model of me), `brain.obj` with `diffuse.jpg`, `normal.jpg`, `spec.jpg`. Spring caches `/models/**` for 7 days. `Brain.fbx` isn't used by the web app — three.js loads the OBJ.

## Tests

```bash
cd backend && mvn test
```
