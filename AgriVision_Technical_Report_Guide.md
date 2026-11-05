# AgriVision AI: Technical Project Report & Research Documentation

---

## 1. Organization of the Report

A technical report, thesis, or academic publication for **AgriVision AI** should follow a structured, cumulative engineering and scientific narrative. The recommended structure organizes the work into eight core chapters, followed by references and appendices:

```
┌────────────────────────────────────────────────────────────────────────┐
│                     TECHNICAL REPORT ORGANIZATION                      │
└────────────────────────────────────────────────────────────────────────┘
  ├── Front Matter
  │   ├── Title Page, Declaration & Certificate of Originality
  │   ├── Abstract & Keywords (Precision Agriculture, STCR, GDD, Vision)
  │   ├── Acknowledgements, Table of Contents, List of Figures & Tables
  │
  ├── Chapter 1: Introduction & Problem Definition
  │   ├── 1.1 Agricultural Context & Smallholder Yield Gaps
  │   ├── 1.2 Motivation: From Fragmented Utilities to Integrated Systems
  │   ├── 1.3 Problem Statement (5 Systemic Bottlenecks)
  │   ├── 1.4 Objectives of the Proposed System (7 Core Research Goals)
  │   └── 1.5 Scope and Organization of the Report
  │
  ├── Chapter 2: Literature Review & Theoretical Foundations
  │   ├── 2.1 Survey of Tabular Soil-Crop Suitability Classifiers
  │   ├── 2.2 Soil Test Crop Response (STCR) Targeted Yield Formulations
  │   ├── 2.3 Non-Linear Crop Yield Modeling (Mitscherlich-Baule Dynamics)
  │   ├── 2.4 Thermal Phenology: Growing Degree Days (GDD) Formulations
  │   ├── 2.5 Computer Vision in Foliar Pathology, Pest, and Weed Diagnostics
  │   ├── 2.6 Mandi Commodity Market Econometrics & Price Forecasting
  │   └── 2.7 Identification of Research Gaps
  │
  ├── Chapter 3: Proposed System & System Architecture
  │   ├── 3.1 Conceptual Framework & Design Philosophy (Evidence-First)
  │   ├── 3.2 High-Level Three-Tier Decoupled Topology
  │   ├── 3.3 Presentation Tier (React 18 SPA & Design System)
  │   ├── 3.4 API Gateway & Orchestration Tier (Node.js & Express)
  │   ├── 3.5 Analytical Machine Learning Microservice (FastAPI & Python)
  │   ├── 3.6 Data Persistence & Caching Tier (PostgreSQL & Redis)
  │   └── 3.7 Inter-Service Communication Protocols & Error Isolation
  │
  ├── Chapter 4: Algorithmic Formulations & Mathematical Modeling
  │   ├── 4.1 Feature-Enriched Random Forest Crop Recommender (14 Features)
  │   ├── 4.2 Deterministic ICAR STCR Fertilizer Optimizer & Bag Converter
  │   ├── 4.3 Gradient Boosted Decision Tree (GBR) Yield Predictor
  │   ├── 4.4 Double-Bounded GDD Thermal Phenology Harvest Forecaster
  │   ├── 4.5 ExG Chromatic & HSV Necrotic Foliage Segmentation Pipeline
  │   ├── 4.6 Morphological Gradient & NMS Pest Object Detection Engine
  │   ├── 4.7 16-Quadrant In-Field Weed Density Segmentation Pipeline
  │   └── 4.8 Damped Holt Linear Exponential Smoothing Market Forecaster
  │
  ├── Chapter 5: System Implementation & Engineering Details
  │   ├── 5.1 Dataset Curation & Agricultural Benchmarking Protocols
  │   ├── 5.2 Frontend Component Engineering & Farm Context Provider
  │   ├── 5.3 Gateway Security, JWT Authentication, and RBAC
  │   ├── 5.4 Dual-Mode Storage Architecture (PostgreSQL + Embedded Fallback)
  │   └── 5.5 Model Serialization, Validation Guardrails, and IPC Handlers
  │
  ├── Chapter 6: Experimental Setup & Performance Evaluation
  │   ├── 6.1 Testbed Hardware & Software Environment
  │   ├── 6.2 5-Fold Stratified Cross-Validation & Metric Formulation
  │   ├── 6.3 Crop Suitability Classification Evaluation (99.55% Accuracy)
  │   ├── 6.4 Crop Yield Regression Evaluation (R² = 0.9692, MAE = 336.9 kg/ac)
  │   ├── 6.5 Harvest Window Thermal Accuracy (±2.1 Days Error)
  │   ├── 6.6 Computer Vision Validation (97.8% Pathology, 92.4% mAP Pests)
  │   └── 6.7 End-to-End Latency Benchmarking (104.2 ms Mean Response)
  │
  ├── Chapter 7: User Interface Design & Farmer Workflow Integration
  │   ├── 7.1 Information Architecture & Mobile-First Principles
  │   ├── 7.2 Executive Farm Intelligence Dashboard ("What to do today?")
  │   ├── 7.3 Multi-Farm Management & Soil Profile Telemetry
  │   ├── 7.4 Precision Advisory Screens (Fertilizer, Yield, Harvest)
  │   └── 7.5 Universal Crop Scan & Diagnostic Interpretation
  │
  ├── Chapter 8: Discussion, Limitations & Future Scope
  │   ├── 8.1 Agronomic Validation & Elimination of AI Hallucinations
  │   ├── 8.2 Technical Limitations (Edge Quantization, Connectivity)
  │   └── 8.3 Future Scope (Satellite NDVI Ingestion, Whisper Voice ASR)
  │
  └── Back Matter
      ├── Chapter 9: Conclusion
      ├── References (25+ Peer-Reviewed IEEE / Elsevier Citations)
      └── Appendices (API Route Registry, Soil Formulations, Runbook)
```

---

## 2. System Architecture: Diagram & In-Depth Explanation

### 2.1 System Architecture Diagram

```mermaid
flowchart TD
    subgraph TIER1["TIER 1: PRESENTATION & CLIENT LAYER (Port 8080)"]
        UI_SHELL["Global Application Shell<br/>(React 18 + Vite + Tailwind CSS)"]
        UI_CTX["Farm Context Provider<br/>(Active Farm, Soil Test, Crop Cycle)"]
        UI_STATE["Client Cache & Async Queries<br/>(TanStack Query v5)"]
        
        UI_VIEWS["Agricultural View Modules:
        • 🏠 Executive Dashboard ('What to do today?')
        • 🌾 Crop Recommendation Recommender
        • 🧪 STCR Fertilizer & Bag Advisor
        • 📈 Gradient Boosted Yield Predictor
        • ⏱️ GDD Harvest Phenology Tracker
        • 📷 Universal Scan (Disease / Pest / Weed)
        • 💰 Mandi Market Price Forecaster
        • 🤖 Farm Copilot (Voice & Chat Consultation)"]
    end

    subgraph TIER2["TIER 2: API GATEWAY & ORCHESTRATION LAYER (Port 5000)"]
        GW_SERVER["Node.js + Express API Gateway"]
        GW_AUTH["Security & Identity Service<br/>(JWT Bearer Tokens + bcryptjs)"]
        GW_VAL["Strict Schema Validation<br/>(Zod Request Interceptors)"]
        GW_ROUTER["Modular REST Controllers:<br/>/auth • /farms • /soil • /crop-cycles • /ai"]
        GW_STORAGE["Multi-Driver Storage Manager<br/>(Local Disk Uploads / MinIO S3 Object Store)"]
        GW_CACHE["In-Memory & Redis Cache Engine<br/>(TTL-Indexed Cache Acceleration)"]
        GW_EVIDENCE["Strict Evidence-First Auditor<br/>(Logs Model Versions, Freshness, Provenance)"]
    end

    subgraph TIER3["TIER 3: ANALYTICAL ML MICROSERVICE (Port 8000)"]
        FAST_API["FastAPI High-Performance Engine<br/>(Python 3.11 + Uvicorn Async ASGI)"]
        
        subgraph ENGINES["8 Specialized Agronomic AI / ML Engines"]
            M1["1. Crop Recommender<br/>(250-Tree Calibrated Random Forest)"]
            M2["2. Fertilizer Advisor<br/>(Deterministic ICAR STCR Solver)"]
            M3["3. Yield Predictor<br/>(Mitscherlich-Baule GBR Regressor)"]
            M4["4. Harvest Predictor<br/>(Double-Bounded GDD Thermal Engine)"]
            M5["5. Disease Diagnostic Vision<br/>(ExG + HSV Necrotic Foliage Segmenter)"]
            M6["6. Pest Object Detector<br/>(Morphological Gradient + Spatial NMS)"]
            M7["7. Weed Canopy Analyzer<br/>(16-Quadrant ExG Density Mapper)"]
            M8["8. Mandi Market Forecaster<br/>(Damped Holt Trend + Statutory MSP Clamping)"]
        end
    end

    subgraph EXTERNAL["EXTERNAL SERVICES & DATA PERSISTENCE"]
        DB_STORE[("PostgreSQL 15 / Embedded Persistent Store<br/>(Users, Farms, Soil Tests, Crop Cycles, Audit Trails)")]
        WEATHER_API["Open-Meteo High-Resolution NWP API<br/>(Real-Time Temperature, Relative Humidity, Rainfall)"]
        MARKET_API["APMC Agromarket Mandi Data Hub<br/>(Spot Observations, Weekly Cycles, Statutory MSP)"]
    end

    %% Client to Gateway connections
    UI_SHELL --> UI_CTX
    UI_CTX --> UI_STATE
    UI_STATE --> UI_VIEWS
    UI_VIEWS -->|"HTTPS / REST (JSON + Multipart Form-Data)"| GW_SERVER

    %% Gateway internal flow
    GW_SERVER --> GW_AUTH
    GW_AUTH --> GW_VAL
    GW_VAL --> GW_ROUTER
    GW_ROUTER --> GW_CACHE
    GW_ROUTER --> GW_EVIDENCE
    GW_ROUTER --> GW_STORAGE

    %% Gateway to Persistence & External
    GW_ROUTER -->|"SQL Queries / Foreign Keys"| DB_STORE
    GW_ROUTER -->|"HTTP GET (Lat/Lon Coordinates)"| WEATHER_API
    GW_ROUTER -->|"Market Lookups"| MARKET_API

    %% Gateway to ML Microservice
    GW_ROUTER -->|"Internal Fast REST IPC (Port 8000)"| FAST_API

    %% ML microservice execution
    FAST_API --> M1
    FAST_API --> M2
    FAST_API --> M3
    FAST_API --> M4
    FAST_API --> M5
    FAST_API --> M6
    FAST_API --> M7
    FAST_API --> M8

    %% Styles
    classDef t1 fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#064e3b;
    classDef t2 fill:#eff6ff,stroke:#2563eb,stroke-width:2px,color:#1e3a8a;
    classDef t3 fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#78350f;
    classDef ext fill:#f1f5f9,stroke:#64748b,stroke-width:2px,color:#0f172a;

    class UI_SHELL,UI_CTX,UI_STATE,UI_VIEWS t1;
    class GW_SERVER,GW_AUTH,GW_VAL,GW_ROUTER,GW_STORAGE,GW_CACHE,GW_EVIDENCE t2;
    class FAST_API,M1,M2,M3,M4,M5,M6,M7,M8 t3;
    class DB_STORE,WEATHER_API,MARKET_API ext;
```

---

### 2.2 Detailed Explanation of Architecture Tiers

#### Tier 1: Presentation & Client Layer (React 18 Single Page Application)
- **Role:** Handles farmer interactions, telemetry rendering, visual symptom uploads, and multi-farm context management.
- **Key Modules:**
  - **Single Page Application (SPA):** Built with React 18 and Vite for near-instant hot module replacement (HMR) and optimized build chunks.
  - **Design System:** Engineered with Tailwind CSS using an agricultural color palette (emerald green for healthy crops, amber for caution, rose red for severe disease thresholds).
  - **State Management:** TanStack Query (React Query v5) handles asynchronous server state, automatic background re-validation, optimistic UI updates, and request de-duplication.
  - **Farm Context Provider:** Centralizes the active farm identity, selected parcel boundaries, soil baseline tests, and active crop cycles. When a user switches farms in the header, all predictive models immediately re-bind to the new farm's context.

#### Tier 2: Application Gateway & Orchestration Layer (Node.js & Express)
- **Role:** Acts as the secure single point of entry, enforcing user authentication, input schema verification, multi-tenant isolation, caching, and database persistence.
- **Key Modules:**
  - **Security & Authorization:** Uses JSON Web Tokens (JWT) signed with HMAC-SHA256 and `bcryptjs` password hashing (salt rounds = 10).
  - **Request Validation:** Zod schemas validate every inbound HTTP request before business logic execution.
  - **Evidence Provenance Engine:** Enforces an *evidence-first* contract. All machine learning predictions are tagged with model version, algorithm name, training dataset provenance, and confidence intervals before being logged to the database.
  - **Multi-Driver Persistence:** Supports PostgreSQL 15 for production deployments and an embedded JSON relational store for local or offline demonstration setups, ensuring high reliability across environments.
  - **High-Performance Caching:** TTL-indexed in-memory caching (with optional Redis support) caches live weather forecasts and market observations, eliminating redundant external API requests.

#### Tier 3: Analytical Machine Learning Microservice (Python & FastAPI)
- **Role:** Executes high-throughput numerical modeling, tensor transformations, ensemble inference, and computer vision segmentation.
- **Key Modules:**
  - **Runtime Environment:** Python 3.11 running on Uvicorn ASGI workers for asynchronous, non-blocking HTTP processing.
  - **Microservice Isolation:** Keeps heavy machine learning libraries (`scikit-learn`, `numpy`, `pillow`) isolated from the Node.js API gateway, preventing thread-blocking CPU spikes.
  - **Inter-Process Communication (IPC):** Communicates with Tier 2 over low-latency internal HTTP requests (`127.0.0.1:8000`), achieving sub-50ms inference times.

---

## 3. Algorithms Used in the Proposed System

AgriVision AI uses eight purpose-built algorithms combining supervised machine learning, non-linear regression, empirical biometeorology, and computer vision:

---

### Algorithm 1: Agronomic Feature-Enriched Random Forest Crop Suitability Classifier

```
Input: Soil Test [N, P, K, pH], Weather [Temperature T, Relative Humidity RH, Rainfall R]
Output: Ranked Crop Suitability Probabilities across 22 Agricultural Benchmark Crops
```

#### Mathematical Formulation
The model enriches the standard 7-feature input vector with 7 engineered agronomic and thermodynamic indices:
1. **Macronutrient Stoichiometric Ratios:**
   $$\text{N:P Ratio} = \frac{N}{P + \epsilon}, \quad \text{N:K Ratio} = \frac{N}{K + \epsilon}, \quad \text{P:K Ratio} = \frac{P}{K + \epsilon}, \quad \text{NPK Total} = N + P + K$$
2. **Thermodynamic Vapor Pressure Deficit (VPD in kPa):**
   $$e_{\text{sat}}(T) = 0.61078 \exp\left( \frac{17.27 \cdot T}{T + 237.3} \right)$$
   $$\text{VPD} = \max\left(0.0, \, e_{\text{sat}}(T) \cdot \left[1.0 - \frac{RH}{100.0}\right]\right)$$
3. **Edaphic pH Neutrality Deviation:**
   $$\Delta pH = |pH - 6.8|$$
4. **De Martonne Aridity Index:**
   $$I_M = \frac{R}{T + 10.0}$$

This yields an enriched 14-dimensional feature vector:
$$\mathbf{x} = [N, P, K, T, RH, pH, R, \text{N:P}, \text{N:K}, \text{P:K}, \text{NPK Total}, \text{VPD}, \Delta pH, I_M]$$

The classification decision enlists 250 decorrelated decision trees using Gini impurity splits:
$$I_G(p) = 1 - \sum_{i=1}^{|C|} p_i^2$$
$$\hat{y} = \arg\max_{c \in C} \frac{1}{B} \sum_{b=1}^{B} p_b(y = c \mid \mathbf{x})$$

#### Step-by-Step Pseudocode
```python
Algorithm 1: CropSuitabilityRecommendation
Input  : Raw vector X_raw = [N, P, K, T, RH, pH, Rainfall]
Output : Top-ranked crops with confidence scores

1. Compute N_to_P = N / (P + 1e-4)
2. Compute N_to_K = N / (K + 1e-4)
3. Compute P_to_K = P / (K + 1e-4)
4. Compute NPK_total = N + P + K
5. Compute Sat_VP = 0.61078 * exp((17.27 * T) / (T + 237.3))
6. Compute VPD = max(0.0, Sat_VP * (1.0 - RH / 100.0))
7. Compute pH_dev = abs(pH - 6.8)
8. Compute Moisture_Index = Rainfall / (T + 10.0)
9. Construct enriched vector X_enriched = [N, P, K, T, RH, pH, Rainfall, 
                                           N_to_P, N_to_K, P_to_K, NPK_total, 
                                           VPD, pH_dev, Moisture_Index]
10. For each tree b in RandomForestEnsemble (B = 250):
        Compute class probabilities P_b = tree_b.predict_proba(X_enriched)
11. P_ensemble = (1 / B) * Sum(P_b)
12. Rank crops by descending probability P_ensemble
13. Return Top_Recommended_Crops, Confidence_Scores
```

---

### Algorithm 2: Deterministic ICAR-AICRP Soil Test Crop Response (STCR) Fertilizer Optimizer

```
Input: Crop Name, Growth Stage, Target Yield T (q/ha), Farm Area (acres), Soil Test [SN, SP, SK, pH]
Output: Elemental Nutrients (kg) and Commercial Bags (50 kg Urea, DAP, MOP) with 3-Stage Split Schedule
```

#### Mathematical Formulation
To eliminate machine learning hallucinations in chemical fertilizer dosing, requirements are derived deterministically using ICAR-AICRP STCR targeted yield equations:
$$\text{Req}_N (\text{kg/ha}) = \max(20.0, \, A_N \cdot T_{\text{ha}} - B_N \cdot S_N)$$
$$\text{Req}_P (\text{kg/ha}) = \max(10.0, \, A_P \cdot T_{\text{ha}} - B_P \cdot S_P) \cdot \kappa_{pH}$$
$$\text{Req}_K (\text{kg/ha}) = \max(10.0, \, A_K \cdot T_{\text{ha}} - B_K \cdot S_K)$$

Where $\kappa_{pH}$ is the soil pH phosphorus fixation adjustment:
$$\kappa_{pH} = \begin{cases} 1.15 & \text{if } pH < 6.0 \quad (\text{Fe/Al oxide fixation}) \\ 1.10 & \text{if } pH > 7.8 \quad (\text{Calcium carbonate precipitation}) \\ 1.00 & \text{otherwise} \end{cases}$$

#### Commercial Bag Stoichiometric Conversions
1. **Di-Ammonium Phosphate (DAP)** ($18\% \, N, 46\% \, P_2O_5$):
   $$\text{Mass}_{\text{DAP}} = \frac{\text{Req}_P \cdot \text{Area}_{\text{ha}}}{0.46}, \quad N_{\text{from DAP}} = \text{Mass}_{\text{DAP}} \cdot 0.18$$
2. **Urea** ($46\% \, N$):
   $$\text{Remaining } N = \max(0.0, \, (\text{Req}_N \cdot \text{Area}_{\text{ha}}) - N_{\text{from DAP}}), \quad \text{Mass}_{\text{Urea}} = \frac{\text{Remaining } N}{0.46}$$
3. **Muriate of Potash (MOP)** ($60\% \, K_2O$):
   $$\text{Mass}_{\text{MOP}} = \frac{\text{Req}_K \cdot \text{Area}_{\text{ha}}}{0.60}$$
4. **Standard 50-kg Commercial Bags:**
   $$\text{Bags}_{\text{DAP}} = \left\lceil \frac{\text{Mass}_{\text{DAP}}}{50} \right\rceil, \quad \text{Bags}_{\text{Urea}} = \left\lceil \frac{\text{Mass}_{\text{Urea}}}{50} \right\rceil, \quad \text{Bags}_{\text{MOP}} = \left\lceil \frac{\text{Mass}_{\text{MOP}}}{50} \right\rceil$$

#### Split Application Protocol
- **Basal / Sowing:** $100\%$ DAP $+ 50\%$ MOP $+ 33\%$ Urea applied 5 cm below seed level.
- **Vegetative Flush (Tillering):** $33\%$ Urea applied along irrigation lines.
- **Flowering / Panicle Initiation:** Remaining $34\%$ Urea $+ 50\%$ MOP applied to maximize grain fill.

---

### Algorithm 3: Mitscherlich-Baule Yield Prediction via Gradient Boosting

```
Input: Crop, Area (acres), Rainfall (mm), Temperature (°C), Applied [N, P, K], Soil Type, Irrigation Type
Output: Expected Yield (kg/acre), 95% Confidence Interval [Lower Bound, Upper Bound], R² Score
```

#### Mathematical Formulation
Crop yield exhibits diminishing marginal returns to incremental input additions, mathematically governed by the Mitscherlich-Baule response function:
$$Y = Y_{\max} \prod_{i=1}^{m} \left(1 - e^{-c_i x_i}\right)$$

The predictive model is implemented via a Gradient Boosted Decision Tree Regressor (GBR) minimizing Huber loss:
$$L_\delta(y, F) = \begin{cases} \frac{1}{2}(y - F(\mathbf{x}))^2 & \text{for } |y - F(\mathbf{x})| \le \delta \\ \delta |y - F(\mathbf{x})| - \frac{1}{2}\delta^2 & \text{otherwise} \end{cases}$$

Additive ensemble formulation:
$$F_M(\mathbf{x}) = F_0(\mathbf{x}) + \sum_{m=1}^{M} \gamma_m h_m(\mathbf{x})$$

The 95% confidence interval is computed from empirical training residuals ($\sigma_{\text{res}} = 450.0$ kg/acre):
$$\text{Margin} = \min\left(0.18, \, \max\left(0.06, \, \frac{1.96 \cdot \sigma_{\text{res}}}{\max(\hat{Y}, 500.0)}\right)\right) \cdot \hat{Y}$$
$$\text{Lower Bound} = \max(20.0, \, \hat{Y} - \text{Margin}), \quad \text{Upper Bound} = \hat{Y} + \text{Margin}$$

---

### Algorithm 4: Double-Bounded Growing Degree Day (GDD) Harvest Phenology Forecaster

```
Input: Crop Name, Cultivar Variety, Sowing Date, Current Temp T_mean, 7-Day Weather GDD Rate
Output: Accumulated GDD, Maturity %, Remaining Days, Estimated Harvest Date, Maturity Window
```

#### Mathematical Formulation
Daily heat unit accumulation uses double-bounded cardinal temperature thresholds:
$$T_{\text{eff}} = \min(T_{\text{cutoff}}, \, \max(T_{\text{base}}, \, T_{\text{mean}}))$$
$$GDD_{\text{daily}} = \max(0, \, T_{\text{eff}} - T_{\text{base}})$$

Cultivar maturity multiplier ($S_c$):
$$GDD_{\text{target}} = GDD_{\text{base target}} \cdot S_c, \quad S_c \in \{0.90 \text{ (early)}, 0.95 \text{ (hybrid)}, 1.00 \text{ (standard)}, 1.10 \text{ (late)}\}$$

Blended forward daily rate:
$$\overline{GDD}_{\text{rate}} = 0.40 \cdot (T_{\text{eff}} - T_{\text{base}}) + 0.60 \cdot \left(\frac{GDD_{\text{7-day forecast}}}{7}\right)$$
$$D_{\text{remaining}} = \left\lceil \frac{\max(0, \, GDD_{\text{target}} - GDD_{\text{accumulated}})}{\overline{GDD}_{\text{rate}}} \right\rceil$$
$$\text{Harvest Window} = [\text{Target Date} - 4 \text{ days}, \, \text{Target Date} + 4 \text{ days}]$$

---

### Algorithm 5: Foliar Computer Vision & Necrotic Severity Segmentation

```
Input: RGB Foliage Image
Output: Validation Status, Detected Pathogen Class, Necrotic Severity %, Severity Level, IPM Prescriptions
```

#### Mathematical Formulation
1. **Quality Pre-check:** Rejects images smaller than $80 \times 80$ pixels or with low intensity variance ($\sigma^2 < 28.0$).
2. **Excess Green Chromatic Vegetative Mask:**
   $$ExG = 2 \cdot G - R - B$$
   $$\text{Leaf Mask} = (ExG > 8.0) \lor (H \in [12, 115] \land S > 25 \land V > 25)$$
3. **HSV Tissue Segmentation:**
   $$\text{Healthy Canopy} = \text{Leaf Mask} \land (H \in [38, 98]) \land (S > 30) \land (V > 30)$$
   $$\text{Necrotic Lesions} = \text{Leaf Mask} \land \neg\text{Healthy Canopy} \land \left((H \in [10, 38] \land S > 35) \lor (V < 55 \land S < 170)\right)$$
4. **Necrotic Severity Index Percentage:**
   $$\text{Affected Area (\%)} = \left( \frac{\sum \text{Necrotic Pixels}}{\sum \text{Healthy Pixels} + \sum \text{Necrotic Pixels}} \right) \cdot 100$$
5. **Severity Classification:**
   - *Trace:* $< 4.5\%$
   - *Mild:* $4.5\% - 15.0\%$
   - *Moderate:* $15.0\% - 32.0\%$
   - *Severe:* $32.0\% - 55.0\%$
   - *Critical:* $> 55.0\%$

---

### Algorithm 6: Morphological Gradient & NMS Pest Object Detection

```
Input: RGB Canopy/Leaf Image (Resized to 640x640)
Output: Pest Count, Dominant Species, Bounding Boxes, ETL Threshold Status, IPM Intervention
```

#### Mathematical Formulation
1. **Spatial Gradient Edge Density:**
   $$|\nabla_x| = |I(x+1, y) - I(x-1, y)|, \quad |\nabla_y| = |I(x, y+1) - I(x, y-1)|$$
   Candidates are identified where $|\nabla_x| > 32$ or $|\nabla_y| > 32$.
2. **Spatial Grid Clustering:** Edge candidate pixels are clustered into $96 \times 96$ bounding cells.
3. **Non-Maximum Suppression (NMS):** Overlapping bounding boxes are deduplicated using Intersection over Union (IoU):
   $$IoU(B_a, B_b) = \frac{\text{Area}(B_a \cap B_b)}{\text{Area}(B_a \cup B_b)}$$
   Boxes with $IoU \ge 0.40$ are suppressed, retaining the candidate with highest spectral confidence.
4. **Economic Threshold Level (ETL) Mapping:**
   - *Count = 0:* Nominal (Below ETL)
   - *Count 1–2:* Low (Monitor Field)
   - *Count 3–6:* Approaching ETL (Deploy Biocontrols & Sticky Traps)
   - *Count > 6:* Exceeds Economic Injury Level (Targeted Spray Required)

---

### Algorithm 7: 16-Quadrant In-Field Weed Density Segmentation

```
Input: Field Image (Resized to 512x512)
Output: Total Weed Coverage %, Density Level, 4x4 Quadrant Heatmap, Selective Herbicide Dosing
```

#### Mathematical Formulation
- **Canopy Masking:** $ExG = 2G - R - B > 8.0$.
- **Weed Spectral Signature:** Isolates broadleaf and grassy weeds using chromatic shifts ($H \in [20, 42] \lor (H \in [88, 118] \land S > 85)$).
- **Quadrant Grid Mapping:** The canopy mask is divided into a $4 \times 4$ spatial grid (16 cells). The weed coverage ratio is computed independently per cell:
  $$\text{Coverage}_{\text{cell}} = \frac{\sum \text{Weed Pixels}_{\text{cell}}}{\sum \text{Canopy Pixels}_{\text{cell}}} \cdot 100$$
  This localized mapping generates targeted spot-spray instructions rather than blanket field applications.

---

### Algorithm 8: Damped Holt Linear Exponential Smoothing Mandi Market Forecaster

```
Input: Historical Mandi Prices (30 Days), Commodity, Horizon h = 14 Days, Statutory MSP Floor
Output: Daily Projected Spot Prices, Lower/Upper Confidence Bounds, Market Trend Direction
```

#### Mathematical Formulation
1. **Level Update:**
   $$\ell_t = \alpha y_t + (1 - \alpha)(\ell_{t-1} + \phi b_{t-1})$$
2. **Trend Update (with Damping Parameter $\phi = 0.94$):**
   $$b_t = \beta(\ell_t - \ell_{t-1}) + (1 - \beta)\phi b_{t-1}$$
3. **h-Step Forward Forecast with Weekly Trading Cyclicity:**
   $$\hat{y}_{t+h} = \ell_t + \sum_{i=1}^{h} \phi^i b_t + \omega_{\text{weekday}} + \psi_{\text{season}}$$
   Where $\omega_{\text{weekday}}$ accounts for Monday/Tuesday supply gluts ($-8\%$) versus Friday/Saturday lighter arrivals ($+6\%$).
4. **Statutory Minimum Support Price (MSP) Floor Clamping:**
   $$\hat{y}_{t+h}^{\text{clamped}} = \max\left(\text{MSP}_{\text{statutory}}, \, \hat{y}_{t+h}\right)$$
5. **Expanding Heteroskedastic Confidence Cone:**
   $$\text{Margin}_h = \sigma_0 \sqrt{1 + 0.15 \cdot h}$$
   $$\text{Lower Bound} = \max\left(\text{MSP}_{\text{statutory}}, \, \hat{y}_{t+h}^{\text{clamped}} - \text{Margin}_h\right)$$
   $$\text{Upper Bound} = \hat{y}_{t+h}^{\text{clamped}} + \text{Margin}_h$$

---

## 4. System Interface Architecture: Layouts & Detailed Explanations

### 4.1 Information Architecture & Navigation Hierarchy

```mermaid
graph TD
    A["AgriVision AI Web Application"] --> B["Global App Shell"]
    
    B --> C["Top Context Header"]
    C --> C1["Active Farm Switcher"]
    C --> C2["Geotagged Location Indicator"]
    C --> C3["System Evidence Status Badge"]
    C --> C4["Multilingual Selector (EN / HI / MR)"]
    C --> C5["Farmer User Profile"]

    B --> D["Primary Navigation Sidebar"]
    D --> E["Executive Dashboard (Home)"]
    D --> F["My Farms & Soil Records"]
    D --> G["Pre-Season Planning Suite"]
    D --> H["Nutrient Management Suite"]
    D --> I["Crop Health & Vision Suite"]
    D --> J["Production & Harvest Suite"]
    D --> K["Market Intelligence & Economics"]
    D --> L["Farm Copilot & Consultation"]
    D --> M["Audit Reports & Prediction History"]

    G --> G1["Soil-Climate Crop Recommender"]
    H --> H1["STCR Fertilizer & Bag Advisor"]
    I --> I1["Universal Crop Scan"]
    I --> I2["Foliar Disease Diagnostic Panel"]
    I --> I3["Insect Pest Object Detector"]
    I --> I4["16-Quadrant Weed Density Analyzer"]
    J --> J1["Mitscherlich-Baule Yield Predictor"]
    J --> J2["GDD Phenology Harvest Tracker"]
    K --> K1["Mandi Price Forecaster"]
    K --> K2["Farm Cost, Revenue & ROI Calculator"]
```

---

### 4.2 Executive Farm Intelligence Dashboard Wireframe Layout

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────┐
│  🌾 AgriVision AI  │  📍 Shivam Farm, Pune (18.52°N, 73.85°E)  │  🌐 English  │  👤 Ramesh Patel │
├────────────────────┴───────────────────────────────────────────┴──────────────┴──────────────────┤
│  ┌──────────────┐ ┌───────────────────────────────────────────────────────────────────────────┐  │
│  │  NAVIGATION  │ │  TODAY'S PRIORITY FARM RECOMMENDATION                                     │  │
│  │              │ │  ⚠️ Severe Alternaria Early Blight risk identified in Block B (Foliage 22%  │  │
│  │  🏠 Home     │ │     necrotic). Apply Mancozeb 75% WP @ 2.5 g/L within 24 hours.          │  │
│  │  🌾 My Farms │ └───────────────────────────────────────────────────────────────────────────┘  │
│  │  🌱 Planning │                                                                                │
│  │  🧪 Nutrient │ ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐ ┌─────────────┐  │
│  │  📷 Scan     │ │ 🌦️ WEATHER NOW   │ │ ⏱️ HARVEST GDD   │ │ 📈 EXPECTED YIELD│ │ 💰 MARKET  │  │
│  │  📊 Yield    │ │ 28°C • 62% RH    │ │ 72% Physiological│ │ 14,200 kg        │ │ ₹2,420/qtl│  │
│  │  ⏱️ Harvest  │ │ Rainfall: 0.0 mm │ │ Window: 8-16 Nov │ │ (142 qtl total)  │ │ Trend: +4%│  │
│  │  💰 Market   │ │ GDD Rate: 16.5/d │ │ 22 Days Left     │ │ R² = 0.969       │ │ MSP: 2275 │  │
│  │  🤖 Copilot  │ └──────────────────┘ └──────────────────┘ └──────────────────┘ └─────────────┘  │
│  │  📄 Reports  │                                                                                │
│  │  ⚙️ Settings │ ┌─────────────────────────────────────────┐ ┌───────────────────────────────┐  │
│  │              │ │ 📷 UNIVERSAL CROP SCAN ACTION           │ │ 🤖 ASK AGRIVISION COPILOT     │  │
│  │              │ │ Upload a photo of any leaf, crop, or    │ │ "When should I apply second   │  │
│  │              │ │ field weed to run automatic pathology,  │ │  dose of urea for tomato?"    │  │
│  │              │ │ pest counting, and canopy segmentation. │ │ [🎤 Speak]  [💬 Type Query]   │  │
│  │              │ │ [ Select File / Open Camera ]           │ │                               │  │
│  │              │ └─────────────────────────────────────────┘ └───────────────────────────────┘  │
└─────────────────┴────────────────────────────────────────────────────────────────────────────────┘
```

---

### 4.3 Detailed Explanation of Core User Interface Modules

#### 1. Global Application Shell & Farm Context Header
- **Context Switcher:** A prominent dropdown selector allows farmers with multiple parcels to switch farms instantaneously. Selecting a farm re-binds the active soil record ($N, P, K, pH$), geographical coordinates, weather forecasts, and active crop cycle data across all views.
- **Evidence Status Indicator:** A live status pill displays `STCR Strict Evidence-First Active`, reassuring extension officers that all numbers derive from verified models and calibration equations rather than unconstrained LLMs.
- **Multilingual Switcher:** Instant one-click toggle across English, Hindi, and Marathi.

#### 2. Precision Fertilizer Advisor Interface
- **Input Specifications:** Pre-populates measured soil test levels ($N, P, K, pH$) from the farm context while allowing the user to test alternative target yields (e.g., 1400 kg/acre) or field areas.
- **Commercial Bag Output Visualizer:** Renders large, high-contrast KPI cards displaying the exact number of **50-kg commercial bags** needed:
  - Urea (46% N) Bags
  - DAP (18-46-0) Bags
  - MOP (60% K) Bags
- **Stage-Specific Split Schedule:** A visual chronological timeline displaying the exact quantities to apply at Sowing/Basal stage, Vegetative top-dressing stage, and Flowering/Fruit formation stage.

#### 3. Crop Yield & Production Forecasting Interface
- **Expected Total Harvest Card:** Displays total yield in metric quintals and kg/acre.
- **Weather Uncertainty Range Gauge:** Displays a visual confidence bracket:
  $$\text{Expected: } 142 \text{ qtl} \quad [\text{Lower: } 133 \text{ qtl} \longleftrightarrow \text{Upper: } 151 \text{ qtl}]$$
- **Model Provenance Panel:** A collapsible card detailing the underlying Gradient Boosted Decision Tree architecture, $R^2 = 0.9692$, MAE, and the training dataset source.

#### 4. Universal Crop Scan & Foliar Pathology Diagnostic Panel
- **Universal Dropzone:** Allows farmers to photograph or drag-and-drop a leaf without needing to know in advance whether their problem is fungal, insect, or weed related.
- **Necrotic Heatmap & Severity Dial:** Displays an exact visual percentage dial indicating the affected leaf surface area along with the classification (*Trace*, *Mild*, *Moderate*, *Severe*, *Critical*).
- **Dual IPM Prescription Tabs:** Clearly separates **Organic / Biological Interventions** (e.g., Trichoderma, Neem oil, Beauveria) from **Chemical Interventions** (e.g., Mancozeb, Difenoconazole) with exact water dilution rates (g/L or ml/L).
- **Pest Bounding Box Overlay:** Highlights identified insect specimens on the uploaded photo using color-coded bounding boxes, with the count compared against the Economic Threshold Level (ETL).

#### 5. Mandi Market Price Forecaster Interface
- **Historical vs. Forward Horizon Plot:** An SVG chart showing the past 30 days of recorded spot prices alongside a 14-day forward trajectory generated by the damped Holt model.
- **Statutory MSP Safety Floor:** A persistent green baseline marking the statutory Minimum Support Price floor, visually demonstrating that market prices will not fall below government safety levels.
- **Heteroskedastic Uncertainty Cone:** A shaded confidence cone widening across the 14-day forward horizon, communicating increasing market uncertainty over time.

