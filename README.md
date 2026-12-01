# HomeValuate AI — House Price Prediction & Buyer–Seller Platform

Full-stack machine learning web application and real estate marketplace for Indian metropolitan cities (**Bengaluru, Chennai, Delhi NCR, Hyderabad, Kolkata, Mumbai, Pune**). Built with **FastAPI**, **scikit-learn**, **SQLite**, and **React 18 (TypeScript + Vite)**.

---

## Key Features

### 1. Landing Page (`/`) & AI Price Predictor (`/predict`)
- **Responsive Landing Page**: Hero CTA, live SQLite platform stats strip, feature highlights, 3-step guide, and latest featured property listings.
- **ML Price Estimator (`/predict`)**: Preserves the full Random Forest valuation pipeline (`area_sqft`, `bhk`, `bathrooms`, `city`, cascading `locality`, `property_type`, `furnishing`) returning INR valuations in **Lakh / Crore** notation alongside empirical **90% prediction intervals**.
- **3-Model Benchmark (`/about`)**: Compares Linear Regression, Gradient Boosting, and Random Forest evaluated on 29,624 cleaned Indian housing listings.

### 2. Buyer–Seller Marketplace Platform
- **Authentication (`/login`, `/register`)**: Role-based Buyer / Seller / Admin accounts using salted **PBKDF2-HMAC-SHA256** password hashing and signed HMAC-SHA256 bearer tokens.
- **Seller Workflow (`/sell`, `/dashboard`)**:
  - Add & edit listings using the ML model inputs with a **"Get Suggested Price"** button powered by `/predict`.
  - Upload property images saved to `backend/static/uploads/` (validated extension & 5 MB size limit).
  - Manage listings (Edit, Delete, Mark as Sold / Reopen), view buyer inquiries per listing, and explore a **Price vs. Area** comparison chart.
- **Buyer Workflow (`/properties`, `/properties/:id`, `/favorites`)**:
  - Search by keyword and filter by city, price range, BHK, and availability; sort by newest, price, or best AI deal; paginate cleanly.
  - Property detail page compares **Asking Price vs. AI-Predicted Price** with **Underpriced / Fair Deal / Overpriced** badges (within ±10% = Fair Deal).
  - Save/unsave properties to Wishlist (`Favorites`) and send direct inquiries to sellers.
- **Admin Moderation (`/admin`)**: View registered users and remove spam accounts/listings.

---

## Quick Start (One Command)

### Prerequisites
- **Python 3.10+** (Python 3.11 recommended)
- **Node.js 18+** & **npm**

### First-Time Setup
```bash
# 1. Install backend dependencies
cd backend
pip install -r requirements.txt

# 2. Install frontend dependencies
cd ../frontend
npm install
cd ..
```

### Run Entire Application with One Command
From the project root:
```bash
python run.py
```
This automatically initializes & seeds the SQLite database (`backend/house_platform.db`) if empty, launches the **FastAPI Backend** on `http://localhost:8000`, and starts the **React Frontend** on `http://localhost:3000`.

- **Web App**: [http://localhost:3000](http://localhost:3000)
- **API Swagger Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)

---

## Demo Login Credentials (`backend/seed.py`)

Running `python run.py` (or `python backend/seed.py`) populates 10 Indian metropolitan listings and 3 demo accounts:

| Role | Email | Password | Capabilities |
|---|---|---|---|
| **Buyer** | `buyer@demo.com` | `Buyer@123` | Browse, filter, save favorites, send inquiries |
| **Seller** | `seller@demo.com` | `Seller@123` | Add/edit/delete/mark sold listings, ML pricing, view inquiries & chart |
| **Admin** | `admin@demo.com` | `Admin@123` | Full moderation dashboard (`/admin`) + all seller/buyer tools |

*(Login page also includes one-click "Demo Buyer / Demo Seller / Demo Admin" autofill buttons.)*

---

## Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` before deploying:
- `MODEL_PATH`: Path to trained ML model (`models/model.joblib`)
- `DATABASE_PATH`: SQLite DB file path (`house_platform.db`)
- `SECRET_KEY`: Random hex secret used to sign auth tokens
- `PORT`: Backend server port (`8000`)
- `CORS_ALLOWED_ORIGINS`: Allowed frontend origins

---

## Running Tests

```bash
cd backend
pytest -v
```
Tests cover the ML prediction endpoint (`/predict`), dataset/options endpoints (`/options`, `/model-info`), health check, password hashing, deal badge classification, buyer/seller access controls, listing CRUD, image uploads, inquiries, and favorites.

---

Made by Anmol • Powered by FastAPI, scikit-learn, SQLite & React.


---

## Deploying Online in 10 Minutes (Vercel + Render)

1. **Deploy Backend on [Render](https://render.com)**:
   - Create a new **Blueprint** (auto-detects [`render.yaml`](render.yaml)) or a **Web Service** pointing to `Anmol117/House-price-prediction-tool` with **Root Directory** = `backend`, **Build Command** = `pip install -r requirements.txt`, **Start Command** = `python seed.py && uvicorn main:app --host 0.0.0.0 --port $PORT`.
   - Copy your live backend URL (e.g. `https://homevaluate-api.onrender.com`).

2. **Deploy Frontend on [Vercel](https://vercel.com)**:
   - Import the same GitHub repository (`Anmol117/House-price-prediction-tool`).
   - Set **Root Directory** to `frontend` and **Framework Preset** to `Vite`.
   - Add Environment Variable: `VITE_API_URL` = `https://homevaluate-api.onrender.com` (your Render URL).
   - Click **Deploy**. (`frontend/vercel.json` handles SPA routing and backend CORS automatically allows `*.vercel.app` origins.)
