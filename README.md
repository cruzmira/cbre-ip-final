# CBRE Investment Properties - Lease Analysis Tool

AI-powered lease document analysis tool built with React, Vite, and Google Gemini/Vertex AI.

## Local Development

**Prerequisites:**
- Node.js 20.x
- Gemini API Key (get one at https://aistudio.google.com/)

**Setup:**

1. Create `.env.local` file:
   ```
   GEMINI_API_KEY=your_api_key_here
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start development server:
   ```bash
   npm run dev
   ```

4. Open http://localhost:3000 (password: `cbre*`)

---

## Deployment to Google Cloud Run

### Option A: Quick Deploy (with API Key)

```bash
# Set your project
gcloud config set project YOUR_PROJECT_ID

# Create secret for API key
echo -n "YOUR_GEMINI_API_KEY" | gcloud secrets create gemini_api_key --data-file=-

# Deploy
gcloud run deploy cbre-ip \
  --source=. \
  --region=us-central1 \
  --allow-unauthenticated \
  --memory=2Gi \
  --timeout=300 \
  --set-env-vars="APP_PASSWORD=your_secure_password" \
  --update-secrets=GEMINI_API_KEY=gemini_api_key:latest
```

### Option B: Deploy with Vertex AI (Recommended for Production)

Uses GCP service account instead of API key — more secure, no key management.

```bash
# Set your project
export PROJECT_ID=your-project-id
export REGION=us-central1

gcloud config set project $PROJECT_ID

# Enable required APIs
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  aiplatform.googleapis.com \
  storage.googleapis.com

# Deploy (Vertex AI uses default service account)
gcloud run deploy cbre-ip \
  --source=. \
  --region=$REGION \
  --allow-unauthenticated \
  --memory=2Gi \
  --cpu=2 \
  --timeout=300 \
  --set-env-vars="PROJECT_ID=$PROJECT_ID,LOCATION=$REGION,APP_PASSWORD=your_secure_password"
```

### Option C: CI/CD with Cloud Build

The repository includes `cloudbuild.yaml` for automated deployments.

```bash
# Trigger a build manually
gcloud builds submit --config=cloudbuild.yaml \
  --substitutions=_REGION=us-central1,_APP_PASSWORD=your_secure_password
```

Or connect to a Git repository for automatic deployments on push.

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PROJECT_ID` | For Vertex AI | GCP Project ID |
| `LOCATION` | For Vertex AI | GCP Region (default: us-central1) |
| `GEMINI_API_KEY` | For API Key mode | Gemini API key |
| `APP_PASSWORD` | Optional | Login password (default: cbre*) |
| `GCS_BUCKET_NAME` | Optional | GCS bucket for file uploads |
| `PORT` | Optional | Server port (default: 8080) |

---

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   React App     │────▶│  Express Server │────▶│  Vertex AI /    │
│   (Vite build)  │     │  /api/gemini    │     │  Gemini API     │
└─────────────────┘     └─────────────────┘     └─────────────────┘
        │                       │
        │                       ▼
        │               ┌─────────────────┐
        └──────────────▶│  Static Files   │
                        │  (dist/)        │
                        └─────────────────┘
```

- **Local dev**: Frontend calls Gemini SDK directly (API key in `.env.local`)
- **Production**: Frontend calls `/api/gemini` proxy, server uses Vertex AI

---

## License

Proprietary - CBRE
