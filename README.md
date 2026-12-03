# OceanCast AI

### Marine Weather Forecasting, Ocean Wave Prediction and AI-Based Marine Safety Intelligence Platform Using Machine Learning

OceanCast AI is a software-based marine intelligence platform that combines external marine weather forecasts, machine-learning-based wave prediction, explainable AI, historical analysis, and experimental marine risk assessment.

The platform is developed as an academic AI & Data Science project to explore how machine learning and marine environmental data can support the understanding of ocean conditions.

> **Important:** OceanCast AI is an experimental academic platform. It is not an official marine weather warning service, navigation system, or authoritative safety tool.

## Features

- **Marine weather forecasting:** Retrieves marine and weather forecast data using the Open-Meteo APIs.
- **Wave prediction:** Machine-learning-based wave-height prediction.
- **Multi-horizon forecasting:** Experimental ML predictions for 3-hour, 6-hour, 12-hour, and 24-hour horizons.
- **Interactive ocean map:** Location selection and coordinate synchronization.
- **Historical ML replay:** Explore historical model predictions and marine data.
- **Marine AI assistant:** Interactive assistance for understanding marine conditions.
- **Marine safety intelligence:** Rule-based marine condition assessment.
- **Anomaly detection:** Identifies unusual patterns in marine inputs.
- **SHAP explainability:** Examines feature contributions to model predictions.
- **Experimental storm-risk assessment:** Exploratory risk scoring.
- **Forecast uncertainty analysis:** Provides additional model uncertainty diagnostics.
- **Responsive dashboard:** Desktop- and mobile-friendly interface.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript |
| Styling | Tailwind CSS v4 |
| Visualization | Recharts |
| Mapping | Leaflet, React Leaflet |
| Icons | Lucide |
| Backend | Python 3.11, FastAPI |
| Data processing | NumPy, Pandas |
| Machine learning | Scikit-learn, Extra Trees |
| Explainable AI | SHAP |
| Model storage | Joblib |
| HTTP requests | HTTPX |
| External data | Open-Meteo Marine API and Weather API |

## Architecture

```text
OceanCastAI/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   └── services/
│   ├── data/
│   │   └── ml/
│   ├── models/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   └── lib/
│   └── package.json
├── .gitignore
├── README.md
└── render.yaml
```

## Data Flow

1. The frontend sends location and forecast requests to the FastAPI backend.
2. The backend retrieves external marine and weather data from Open-Meteo.
3. Data-processing and intelligence services prepare relevant inputs.
4. Machine-learning services generate experimental wave predictions.
5. SHAP and uncertainty services provide model diagnostics.
6. The frontend displays forecasts, predictions, maps, and intelligence results.

## Machine Learning Performance

The multi-horizon Extra Trees model was evaluated using Mean Absolute Error (MAE), Root Mean Squared Error (RMSE), and the coefficient of determination (R²).

| Forecast horizon | MAE | RMSE | R² |
|---|---:|---:|---:|
| 3 hours | 0.0416 | 0.0559 | 0.9468 |
| 6 hours | 0.0677 | 0.0878 | 0.8703 |
| 12 hours | 0.0997 | 0.1274 | 0.7357 |
| 24 hours | 0.1406 | 0.1866 | 0.4542 |

These metrics describe the evaluated model results and should not be interpreted as guaranteed real-world forecast accuracy.

### Scientific Limitations

- The training datasets contain archived Open-Meteo marine model data, not direct buoy observations.
- The persistence baseline slightly outperforms the ML model at all evaluated horizons.
- SHAP describes model behaviour and feature contributions; it does not establish physical causality.
- Tree prediction spread is not a calibrated prediction interval.
- The experimental storm-risk score is not an official warning or a calibrated storm probability.
- External forecasts, ML predictions, and experimental estimates represent different sources of information and must be interpreted separately.

## Data Sources and Historical Datasets

OceanCast AI uses:

- [Open-Meteo Marine API](https://open-meteo.com/en/docs/marine-weather-api)
- [Open-Meteo Weather API](https://open-meteo.com/en/docs)

The repository includes the following archived marine-model datasets for historical ML experiments:

- `andaman_sea_history.csv`
- `arabian_sea_history.csv`
- `bay_of_bengal_history.csv`
- `goa_coast_history.csv`
- `lakshadweep_history.csv`

These datasets are archived model data and should not be described as direct buoy measurements.

## Installation and Local Setup

### Prerequisites

- Python 3.11
- Node.js and npm
- Git

### 1. Clone the repository

Replace the placeholder with the actual repository URL after publishing.

```powershell
git clone YOUR_GITHUB_REPOSITORY_URL
cd OceanCastAI
```

### 2. Configure and run the backend

From the project root:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Backend addresses:

- API root: `http://127.0.0.1:8000`
- Health check: `http://127.0.0.1:8000/health`
- Swagger documentation: `http://127.0.0.1:8000/docs`

### 3. Configure and run the frontend

Open a separate terminal from the project root:

```powershell
cd frontend
npm install
npm run dev
```

Frontend address: `http://localhost:3000`

The frontend reads the `NEXT_PUBLIC_API_URL` environment variable to determine the backend API base URL. If it is not set, the application uses `http://localhost:8000`.

For a different backend URL, configure `NEXT_PUBLIC_API_URL` in the frontend environment before starting the application.

## Environment Configuration

### Backend

| Variable | Purpose | Local default |
|---|---|---|
| `FRONTEND_ORIGINS` | Comma-separated list of permitted frontend origins | `http://localhost:3000,http://127.0.0.1:3000` |

### Frontend

| Variable | Purpose | Local default |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend API base URL | `http://localhost:8000` |

Do not commit environment files containing secrets or private configuration.

## API Endpoints

Application routes use the `/api` prefix. The root and health endpoints are served separately.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Backend root status |
| GET | `/health` | Backend health check |
| GET | `/api/status` | Application status |
| GET | `/api/overview` | Dashboard overview |
| POST | `/api/location/validate` | Coordinate validation |
| GET | `/api/marine/forecast` | Marine forecast |
| GET | `/api/marine/intelligence` | Marine intelligence |
| GET, POST | `/api/marine/assistant` | Marine AI assistant |
| GET | `/api/marine/predict` | Wave prediction |
| POST | `/api/marine/ml/predict` | ML prediction |
| GET | `/api/marine/ml/replay` | Historical ML replay |
| GET | `/api/marine/ml/live-predict` | Live ML prediction and diagnostics |
| GET | `/api/marine/storm-risk` | Experimental storm-risk assessment |

Interactive API documentation is available at `http://127.0.0.1:8000/docs` when the backend is running.

## Screenshots

Add genuine screenshots of the running application before publishing. Suggested screenshots:

- Main dashboard
- Marine weather forecast
- Multi-horizon wave prediction
- Interactive ocean map
- Historical ML replay
- Marine AI assistant
- SHAP explainability
- Marine safety intelligence

## Project Structure

This repository uses a monorepo structure:

- `backend/` contains the FastAPI application, data processing, ML services, model artifacts, and historical datasets.
- `frontend/` contains the Next.js application and user-interface components.

## Academic Project Disclaimer

OceanCast AI is developed for educational, research, and demonstration purposes.

It must not be used as the sole source for navigation, vessel operations, emergency decisions, or marine safety planning. Always refer to authoritative meteorological and maritime authorities for operational decisions.

## License

License information will be added after the project licensing decision.
