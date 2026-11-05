# AgriVision AI: System Diagrams, Modeling Workflows & Project Implementation Plan

---

## 1. Data Flow Diagrams (DFD)

Data Flow Diagrams illustrate the architectural movement of data through the AgriVision AI ecosystem, capturing external entities, transformation processes, and underlying data stores.

---

### 1.1 Level 0: Context-Level Data Flow Diagram
The Level 0 Context Diagram establishes the global system boundary of AgriVision AI, defining all external entities that interact with the central precision agriculture processing engine.

```mermaid
flowchart TD
    %% External Entities
    E1["👤 Smallholder Farmer / Producer"]
    E2["🧪 Soil Testing Laboratory / Sensors"]
    E3["🌦️ Open-Meteo NWP Weather API"]
    E4["📊 APMC Mandi Market Network"]
    E5["👨‍🌾 Agronomist / Extension Officer"]
    
    %% Central Process
    P0["0.0<br/>AGRIVISION AI<br/>PRECISION PLATFORM<br/>(Core Processing Engine)"]
    
    %% Entity 1: Farmer Flows
    E1 -->|"1. User Credentials, Field Geotags, Target Yield"| P0
    E1 -->|"2. Canopy Images (Leaves, Pests, Weeds)"| P0
    E1 -->|"3. Natural Voice / Text Farm Queries"| P0
    P0 -->|"4. Commercial Fertilizer Prescription (Urea, DAP, MOP)"| E1
    P0 -->|"5. Disease Diagnosis, Severity Heatmap & IPM Treatments"| E1
    P0 -->|"6. Yield Predictions & GDD Harvest Countdown"| E1
    P0 -->|"7. 14-Day Mandi Price Trajectory & MSP Alerts"| E1
    
    %% Entity 2: Soil Data
    E2 -->|"8. Chemical Macronutrient Assay (N, P, K, pH, EC)"| P0
    
    %% Entity 3: Weather Service
    E3 -->|"9. Hourly & 7-Day Numerical Weather Telemetry (T, RH, Rain)"| P0
    P0 -->|"10. Geotagged Parcel Coordinates (Lat, Lon)"| E3
    
    %% Entity 4: Mandi Market Hub
    E4 -->|"11. Spot Commodity Trading Rates & Arrival Volumes"| P0
    
    %% Entity 5: Extension Officer
    E5 -->|"12. Agronomic Rules & Verification Audits"| P0
    P0 -->|"13. Evidence-First Field Telemetry & Outlier Alerts"| E5

    %% Styles
    classDef ent fill:#f8fafc,stroke:#334155,stroke-width:2px,color:#0f172a;
    classDef proc fill:#ecfdf5,stroke:#059669,stroke-width:3px,color:#064e3b;
    class E1,E2,E3,E4,E5 ent;
    class P0 proc;
```

---

### 1.2 Level 1: Subsystem-Level Data Flow Diagram
The Level 1 DFD decomposes the system into six primary operational sub-processes interacting with five persistent data stores:

```mermaid
flowchart TD
    %% External Entities
    FARMER["👤 Farmer / User"]
    METEO["🌦️ Open-Meteo API"]
    MANDI["📊 Mandi APMC Network"]
    
    %% Data Stores
    D1[("D1: Users & Multi-Farm Context Store")]
    D2[("D2: Soil Test & Nutrient Assay Store")]
    D3[("D3: Active Crop Cycles & GDD Phenology Store")]
    D4[("D4: Vision Scans, Severity & IPM Treatment Store")]
    D5[("D5: Mandi Price History & Statutory MSP Store")]
    
    %% Subsystem Processes
    P1["1.0<br/>Authentication &<br/>Farm Context<br/>Manager"]
    P2["2.0<br/>Pre-Season Crop<br/>Suitability & Yield<br/>Forecasting"]
    P3["3.0<br/>STCR Soil Nutrient<br/>& Commercial Bag<br/>Optimization"]
    P4["4.0<br/>Computer Vision<br/>Health, Disease &<br/>Pest Diagnosis"]
    P5["5.0<br/>Thermal Phenology<br/>& Harvest Window<br/>Tracker"]
    P6["6.0<br/>Econometric Mandi<br/>Price & Revenue<br/>Forecasting"]
    
    %% Flows for Process 1.0
    FARMER -->|"Farm Registration & Boundaries"| P1
    P1 <-->|"Read/Write Farmer Profile & Geotags"| D1
    
    %% Flows for Process 2.0
    D1 -->|"Farm Soil Profile & Acreage"| P2
    P2 <-->|"Historical Yield Trials & Model Weights"| D3
    P2 -->|"Recommended Crops & Yield Range"| FARMER
    
    %% Flows for Process 3.0
    FARMER -->|"Target Yield & Growth Stage"| P3
    D2 -->|"Measured Available N, P, K & pH"| P3
    P3 -->|"Commercial 50-kg Bags (Urea, DAP, MOP) + Split Timing"| FARMER
    P3 -->|"Persist Fertilizer Advisory Record"| D2
    
    %% Flows for Process 4.0
    FARMER -->|"Upload Leaf / Pest / Field Photo"| P4
    P4 <-->|"Store Image Blob & Read IPM Guidelines"| D4
    P4 -->|"Necrotic Severity %, Pest Counts, Dual IPM Prescriptions"| FARMER
    
    %% Flows for Process 5.0
    METEO -->|"7-Day Forecasted Temperatures"| P5
    D3 -->|"Sowing Date & Cultivar GDD Target"| P5
    P5 -->|"Maturity %, Days Left, Harvest Window"| FARMER
    P5 -->|"Update Phenological Stage"| D3
    
    %% Flows for Process 6.0
    MANDI -->|"Historical Spot Rates"| P6
    P6 <-->|"Commodity Baselines & Statutory MSP"| D5
    P6 -->|"14-Day Price Projection with MSP Clamping"| FARMER

    %% Styles
    classDef ent fill:#f8fafc,stroke:#334155,stroke-width:2px,color:#0f172a;
    classDef proc fill:#eff6ff,stroke:#2563eb,stroke-width:2px,color:#1e3a8a;
    classDef store fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#78350f;
    class FARMER,METEO,MANDI ent;
    class P1,P2,P3,P4,P5,P6 proc;
    class D1,D2,D3,D4,D5 store;
```

---

### 1.3 Level 2: Detailed Diagnostic & Nutrient Advisory Processing Pipeline
The Level 2 DFD details the algorithmic transformations that occur when a farmer triggers an in-season crop scan and nutrient advisory request:

```mermaid
flowchart TD
    IMG_IN["Field Photo Upload (Multipart)"] --> P4_1["4.1 Image Quality & Variance Filter<br/>(Rejects Dim / Blurry Uploads)"]
    
    P4_1 -->|"Valid RGB Matrix"| P4_2["4.2 Excess Green (ExG) Chromatic Segmenter<br/>(ExG = 2G - R - B > 8.0)"]
    
    P4_2 -->|"Isolated Foliage Canopy"| P4_3{"4.3 Diagnostic Workflow Router"}
    
    P4_3 -->|"Foliar Pathology Track"| P4_4["4.4 HSV Color-Space Tissue Decomposer<br/>(Healthy vs Chlorotic/Necrotic Lesions)"]
    P4_3 -->|"Insect Pest Track"| P4_5["4.5 Sobel Gradient & Spatial NMS Clusterer<br/>(IoU < 0.40 Deduplication)"]
    P4_3 -->|"Canopy Weed Track"| P4_6["4.6 16-Quadrant Spatial Grid Density Mapper<br/>(Broadleaf vs Grassy Weed Ratios)"]
    
    P4_4 --> P4_7["4.7 Necrotic Severity Index Calculator<br/>(Severity % = Necrotic / Total Leaf * 100)"]
    P4_5 --> P4_8["4.8 Economic Threshold Level (ETL) Evaluator"]
    
    P4_7 --> P4_9["4.9 RAG IPM Knowledge Prescriber<br/>(Matches Biocontrols & Chemical Fungicides)"]
    P4_8 --> P4_9
    P4_6 --> P4_9
    
    P4_9 --> AUDIT["Log Evidence & Model Provenance<br/>(Save to Database)"]
    AUDIT --> OUT["Render Interactive Diagnosis Card to Farmer UI"]

    %% Styles
    classDef step fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#064e3b;
    classDef router fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#78350f;
    classDef out fill:#eff6ff,stroke:#2563eb,stroke-width:2px,color:#1e3a8a;
    class IMG_IN,P4_1,P4_2,P4_4,P4_5,P4_6,P4_7,P4_8,P4_9 step;
    class P4_3 router;
    class AUDIT,OUT out;
```

---

## 2. UML Use Case Diagram

The Use Case Diagram defines system capabilities, user actor boundaries, extension relations, and dependency inclusions across agricultural workflows.

```mermaid
flowchart LR
    %% Primary and Secondary Actors
    subgraph ACTORS["System Actors"]
        A_FARMER["👨‍🌾 Smallholder Farmer<br/>(Primary Actor)"]
        A_AGRO["🧑‍🔬 Agronomist / Extension Officer<br/>(Expert Validator)"]
        A_ADMIN["⚙️ System Administrator<br/>(Platform Operator)"]
        A_WEATHER["🌦️ Weather NWP Service<br/>(Secondary Actor)"]
        A_MANDI["🏛️ APMC Mandi Hub<br/>(Secondary Actor)"]
    end

    %% Use Cases Boundary
    subgraph BOUNDARY["AgriVision AI Precision Agriculture Platform"]
        UC1(["UC-01: Manage Multi-Farm Context & Boundaries"])
        UC2(["UC-02: Ingest Soil Laboratory Test Assays"])
        UC3(["UC-03: Execute Soil-Climate Crop Suitability Ranking"])
        UC4(["UC-04: Generate Targeted STCR Fertilizer Prescription"])
        UC4_1(["UC-04a: Convert to Commercial 50-kg Bags"])
        UC4_2(["UC-04b: Generate 3-Stage Phenological Split Schedule"])
        UC5(["UC-05: Forecast Crop Yield & Uncertainty Intervals"])
        UC6(["UC-06: Universal In-Field Optical Scanning"])
        UC6_1(["UC-06a: Image Quality & Contrast Verification"])
        UC6_2(["UC-06b: Diagnose Foliar Disease & Necrotic %"])
        UC6_3(["UC-06c: Count Pests & Evaluate ETL Thresholds"])
        UC6_4(["UC-06d: Analyze 16-Quadrant Weed Density"])
        UC7(["UC-07: Track Thermal GDD & Pinpoint Harvest Window"])
        UC8(["UC-08: Model Mandi Price Trends & Minimum Support Price"])
        UC9(["UC-09: Consult Conversational Multilingual Farm Copilot"])
        UC10(["UC-10: Review Evidence Provenance & Audit Logs"])
        UC11(["UC-11: Calibrate Model Weights & Retrain Pipelines"])
    end

    %% Actor Connections
    A_FARMER --- UC1
    A_FARMER --- UC2
    A_FARMER --- UC3
    A_FARMER --- UC4
    A_FARMER --- UC5
    A_FARMER --- UC6
    A_FARMER --- UC7
    A_FARMER --- UC8
    A_FARMER --- UC9
    A_FARMER --- UC10

    A_AGRO --- UC4
    A_AGRO --- UC6
    A_AGRO --- UC10

    A_ADMIN --- UC11
    A_ADMIN --- UC10

    %% External Actor Linkages
    UC7 -.->|External API Feed| A_WEATHER
    UC8 -.->|Daily Mandi Feed| A_MANDI

    %% Includes & Extends
    UC4 -->|<<include>>| UC4_1
    UC4 -->|<<include>>| UC4_2

    UC6 -->|<<include>>| UC6_1
    UC6 -.->|<<extend>>| UC6_2
    UC6 -.->|<<extend>>| UC6_3
    UC6 -.->|<<extend>>| UC6_4

    %% Styles
    classDef actor fill:#f8fafc,stroke:#334155,stroke-width:2px,color:#0f172a;
    classDef uc fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#064e3b;
    classDef inc fill:#eff6ff,stroke:#2563eb,stroke-width:1.5px,stroke-dasharray: 5 5,color:#1e3a8a;
    
    class A_FARMER,A_AGRO,A_ADMIN,A_WEATHER,A_MANDI actor;
    class UC1,UC2,UC3,UC4,UC5,UC6,UC7,UC8,UC9,UC10,UC11 uc;
    class UC4_1,UC4_2,UC6_1,UC6_2,UC6_3,UC6_4 inc;
```

---

### 2.1 Formal Use Case Specifications

| Use Case ID | Use Case Name | Primary Actor | Preconditions | Main Success Scenario (Trigger to Output) | Exceptions & Failures |
|:---|:---|:---|:---|:---|:---|
| **UC-04** | Generate Targeted STCR Fertilizer Prescription | Farmer / Agronomist | Active farm created; soil test recorded or default regional values loaded. | 1. Farmer enters crop name, growth stage, target yield ($q/\text{acre}$), and acreage.<br/>2. System resolves STCR coefficients for crop.<br/>3. Computes elemental $N, P, K$ taking into account soil test values.<br/>4. Applies pH fixation correction $\kappa_{pH}$.<br/>5. Formulates commercial Urea, DAP, and MOP 50-kg bags.<br/>6. Outputs 3-stage split application calendar. | Soil values out of physical bounds ($pH < 3$ or $> 11$); prompts user for re-validation. |
| **UC-06** | Universal Optical Crop Scan | Farmer | Smartphone camera or leaf image file ready. | 1. Farmer uploads canopy photo.<br/>2. System validates resolution ($> 80 \times 80$) and contrast.<br/>3. Excess Green ($ExG$) extracts foliage.<br/>4. HSV color space segments necrotic/chlorotic lesions.<br/>5. Severity index % calculated.<br/>6. IPM prescriptions matched from knowledge base.<br/>7. Result displayed with severity heatmap and dual organic/chemical action cards. | Image blurry, monochrome, or non-plant object; triggers friendly re-capture prompt. |
| **UC-07** | Thermal GDD Harvest Forecaster | Farmer | Crop cycle sowing date registered. | 1. System pulls sowing date and cultivar variety.<br/>2. Resolves cardinal base ($T_{\text{base}}$) and cutoff ($T_{\text{cutoff}}$) temperatures.<br/>3. Integrates daily mean temperatures from weather service.<br/>4. Calculates accumulated GDD and maturity percentage.<br/>5. Blends forward 7-day weather trend to pinpoint calendar harvest window ($\pm 2.1$ days). | Weather service timeout; uses calibrated regional climatological averages. |

---

## 3. UML Sequence Diagrams

Sequence diagrams illustrate the time-ordered message interchange between participants across the three-tier architecture during critical workflows.

---

### 3.1 Sequence Diagram A: End-to-End Soil Test Crop Response (STCR) Nutrient Advisory
This diagram depicts the complete execution path for scientific fertilizer dosage calculation:

```mermaid
sequenceDiagram
    autonumber
    actor Farmer as 👨‍🌾 Farmer
    participant UI as 🖥️ React 18 Frontend
    participant CTX as 📦 FarmContext Store
    participant GW as 🚪 Node.js API Gateway
    participant DB as 🗄️ PostgreSQL / Local Store
    participant ML as ⚡ FastAPI ML Microservice
    participant STCR as 📐 ICAR STCR Solver

    Farmer->>UI: Selects "Nutrient Advisor" & inputs Target Yield (14 qtl/ac)
    UI->>CTX: Reads active Farm ID, Parcel Acreage & Baseline Soil Test
    CTX-->>UI: Returns {Soil N: 210, P: 25, K: 280, pH: 6.8, Area: 3.5 ac}
    
    UI->>GW: POST /api/ai/fertilizer-advisor [JWT, Crop, Target Yield, Soil Data]
    Note over GW: Validates payload with Zod Schema<br/>Verifies Bearer JWT Token
    
    GW->>DB: SELECT * FROM farms WHERE id = $farmId
    DB-->>GW: Farm record & location verified
    
    GW->>ML: POST http://127.0.0.1:8000/api/v1/fertilizer/advise (JSON IPC)
    activate ML
    ML->>STCR: advise(crop="Tomato", target=14.0, soil=[210, 25, 280], ph=6.8)
    activate STCR
    
    Note over STCR: 1. FN = A*T - B*SN = (3.8 * 34.6) - (0.40 * 210)<br/>2. FP = (C*T - D*SP) * kappa_pH<br/>3. FK = E*T - F*SK<br/>4. Commercial Bag Stoichiometry:<br/>   DAP = P / 0.46; Remaining N = N - DAP*0.18<br/>   Urea = Rem_N / 0.46; MOP = K / 0.60
    
    STCR-->>ML: Returns {Urea: 4.2 bags, DAP: 2.1 bags, MOP: 1.8 bags, Splits}
    deactivate STCR
    ML-->>GW: HTTP 200 OK {fertilizer_recommendation, elemental_demand, methodology}
    deactivate ML
    
    GW->>DB: INSERT INTO prediction_logs (model="STCR-v2", inputs, output, timestamp)
    DB-->>GW: Prediction audit record persisted
    
    GW-->>UI: HTTP 200 OK {success: true, fertilizer_recommendation, evidence}
    UI->>Farmer: Renders Commercial 50-kg Bags Cards, Split Timeline & Guidance
```

---

### 3.2 Sequence Diagram B: Universal Optical Scan (Foliar Disease & Necrotic Segmentation)
This diagram illustrates the asynchronous computer vision execution path from leaf upload to IPM prescription:

```mermaid
sequenceDiagram
    autonumber
    actor Farmer as 👨‍🌾 Farmer
    participant UI as 🖥️ React 18 UI
    participant GW as 🚪 Node.js Gateway
    participant MULTER as 📁 Multer & Storage Manager
    participant ML as ⚡ FastAPI Vision Service
    participant CV as 👁️ ExG / HSV Segmenter
    participant RAG as 📚 Agronomic RAG Knowledge Base
    participant DB as 🗄️ Database

    Farmer->>UI: Captures leaf photo & clicks "Universal Scan"
    UI->>UI: Previews thumbnail & generates multipart FormData
    
    UI->>GW: POST /api/ai/universal-scan [Multipart: file, farm_id]
    activate GW
    
    GW->>MULTER: saveFile(buffer, folder="disease")
    MULTER-->>GW: Saved locally / MinIO {url: "/uploads/disease/leaf_91.jpg"}
    
    GW->>ML: POST /api/v1/disease/detect (Stream file buffer)
    activate ML
    
    ML->>CV: validate_image_quality(image)
    Note over CV: Check dimensions (width >= 80, height >= 80)<br/>Compute intensity variance (var >= 28.0)
    CV-->>ML: Image validated (Pass)
    
    ML->>CV: estimate_necrotic_severity(image)
    activate CV
    Note over CV: 1. Mask canopy: ExG = 2G - R - B > 8.0<br/>2. Mask healthy: H in [38, 98], S > 30, V > 30<br/>3. Mask necrotic: H in [10, 38] or V < 55<br/>4. Affected % = (Necrotic / Total Leaf) * 100
    CV-->>ML: {affected_pct: 22.4%, severity: "Moderate", detected: "Early_Blight"}
    deactivate CV
    
    ML-->>GW: HTTP 200 OK {detected_disease, confidence: 0.94, affected_area_pct: 22.4}
    deactivate ML
    
    GW->>RAG: getDiseaseKnowledge("Tomato___Early_blight")
    RAG-->>GW: Returns {cultural_controls, biocontrols: ["Trichoderma"], chemical: ["Mancozeb 75% WP @ 2.5g/L"]}
    
    GW->>DB: INSERT INTO disease_scans (farm_id, image_url, disease, severity, ipm_json)
    DB-->>GW: Scan recorded with foreign key linkage
    
    GW-->>UI: HTTP 200 OK {success: true, diagnosis, severity_dial, ipm_prescriptions}
    deactivate GW
    
    UI->>Farmer: Displays Necrotic Area Dial (22.4%), Diagnosis & Actionable IPM Cards
```

---

## 4. Project Implementation Plan (WBS & Roadmap)

The project implementation timeline spans 20 weeks across six structured engineering phases, designed for academic presentation slides (PPT) and thesis documentation.

---

### 4.1 Visual Project Roadmap Timeline
Below is the phase dependency roadmap illustrating key milestones across the project lifecycle:

```mermaid
flowchart LR
    P1["Phase 1 (W1-W3)<br/>Problem Conceptualization<br/>& Agronomic Survey"] --> P2["Phase 2 (W4-W6)<br/>Data Acquisition,<br/>STCR & GDD Benchmarking"]
    
    P2 --> P3["Phase 3 (W7-W11)<br/>AI / ML Modeling &<br/>Computer Vision Pipelines"]
    
    P3 --> P4["Phase 4 (W12-W15)<br/>Three-Tier Full-Stack<br/>Engineering & Services"]
    
    P4 --> P5["Phase 5 (W16-W18)<br/>System Integration,<br/>E2E Tests & Validation"]
    
    P5 --> P6["Phase 6 (W19-W20)<br/>Field Trials, PPT Deck<br/>& Thesis Finalization"]

    %% Milestone Markers
    P1 -.-> M1{{"Milestone 1:<br/>Design Baseline"}}
    P3 -.-> M2{{"Milestone 2:<br/>Models Trained (v2)"}}
    P4 -.-> M3{{"Milestone 3:<br/>Architecture Live"}}
    P5 -.-> M4{{"Milestone 4:<br/>22/22 Tests Passed"}}
    P6 -.-> M5{{"Milestone 5:<br/>Research Complete"}}

    %% Styles
    classDef phase fill:#eff6ff,stroke:#2563eb,stroke-width:2px,color:#1e3a8a;
    classDef ms fill:#ecfdf5,stroke:#059669,stroke-width:2px,color:#064e3b;
    class P1,P2,P3,P4,P5,P6 phase;
    class M1,M2,M3,M4,M5 ms;
```

---

### 4.2 Tabular Work Breakdown Structure (WBS) & Schedule

This table is formatted for inclusion in presentation slides (PPT) and project report scheduling sections:

| Phase | Task ID | Work Breakdown Task Description | Start Week | End Week | Duration | Key Deliverables & Artifacts | Predecessor | Status |
|:---|:---|:---|:---:|:---:|:---:|:---|:---:|:---:|
| **Phase 1** | **T1.1** | Smallholder yield gap analysis & stakeholder interviews | W1 | W1 | 1 Week | Problem definition document | None | Complete |
| | **T1.2** | Review ICAR STCR, FAO 56 GDD, and ML literature | W2 | W2 | 1 Week | Literature survey matrix | T1.1 | Complete |
| | **T1.3** | System requirements specification (SRS) & metrics | W3 | W3 | 1 Week | Approved SRS document | T1.2 | Complete |
| **Phase 2** | **T2.1** | Curate 4,400-sample crop suitability agro-climate dataset | W4 | W4 | 1 Week | `crop_recommendation.csv` | T1.3 | Complete |
| | **T2.2** | Compile ICAR AICRP STCR coefficients for 14 crops | W5 | W5 | 1 Week | `fertilizer_stcr_rules.json` | T2.1 | Complete |
| | **T2.3** | Benchmark FAO 56 cardinal temperatures & GDD stages | W6 | W6 | 1 Week | `phenology_gdd_targets.json` | T2.2 | Complete |
| **Phase 3** | **T3.1** | Train 250-tree Random Forest with 14 engineered features | W7 | W8 | 2 Weeks | RF Model Artifact (99.55% Acc) | T2.1 | Complete |
| | **T3.2** | Train Mitscherlich-Baule Gradient Boosted Yield Pipeline | W8 | W9 | 2 Weeks | GBR Model ($R^2=0.9692$) | T2.2 | Complete |
| | **T3.3** | Engineer ExG chromatic & HSV necrotic foliage vision | W9 | W10 | 2 Weeks | Foliar Pathology Segmenter | T1.3 | Complete |
| | **T3.4** | Implement Sobel gradient NMS pest & 16-quadrant weed vision | W10 | W11 | 2 Weeks | YOLO/NMS Vision Modules | T3.3 | Complete |
| | **T3.5** | Formulate Damped Holt Mandi Price Forecaster with MSP | W11 | W11 | 1 Week | Econometric Price Service | T1.3 | Complete |
| **Phase 4** | **T4.1** | Build FastAPI ML microservice & async ASGI endpoints | W12 | W13 | 2 Weeks | FastAPI Server on Port 8000 | T3.1–T3.5 | Complete |
| | **T4.2** | Develop Node.js API Gateway, JWT auth & Zod validators | W13 | W14 | 2 Weeks | Gateway Server on Port 5000 | T4.1 | Complete |
| | **T4.3** | Implement PostgreSQL relational schema & embedded fallback | W14 | W14 | 1 Week | Dual-mode Database Layer | T4.2 | Complete |
| | **T4.4** | Build React 18 SPA, Tailwind UI & TanStack Query cache | W14 | W15 | 2 Weeks | Responsive Web UI on Port 8080 | T4.2 | Complete |
| **Phase 5** | **T5.1** | Integrate Open-Meteo NWP weather & Mandi APMC APIs | W16 | W16 | 1 Week | Real-time External Connectors | T4.3 | Complete |
| | **T5.2** | Develop automated 22-step E2E integration test suite | W17 | W17 | 1 Week | `run-tests.js` (22/22 Passed) | T5.1 | Complete |
| | **T5.3** | Latency benchmarking & sub-105ms optimization | W18 | W18 | 1 Week | Latency & Profiling Report | T5.2 | Complete |
| **Phase 6** | **T6.1** | Prepare 24-section IEEE-style academic research paper | W19 | W19 | 1 Week | `AgriVision_Research_Paper.md` | T5.3 | Complete |
| | **T6.2** | Compile presentation slides (PPT deck) & thesis final | W20 | W20 | 1 Week | Slide Deck & Project Report | T6.1 | Complete |

---

### 4.3 Risk Management & Mitigation Matrix

| Risk Category | Identified Operational Risk | Likelihood | Impact | Applied Engineering Mitigation in AgriVision AI |
|:---|:---|:---:|:---:|:---|
| **Agronomic** | Deep learning hallucinations generating toxic fertilizer overdoses | High | Critical | Replaced black-box regressors with deterministic **ICAR-AICRP STCR targeted equations**, mathematically constraining recommendations to approved scientific thresholds. |
| **Technical** | External weather API rate limits or network dropouts in rural areas | Moderate | High | Implemented multi-tier caching via in-memory store (10-minute TTL) with a calibrated regional climatological fallback ensuring continuous availability. |
| **Computer Vision** | Poor-quality, blurry, or non-foliar image uploads skewing disease detection | High | Moderate | Implemented automated input validation checking image dimensions ($\ge 80 \times 80$) and intensity variance ($\ge 28.0$), rejecting invalid uploads before inference. |
| **Economic** | Model projecting commodity prices below production costs during harvest gluts | Moderate | High | Implemented **statutory MSP floor clamping**, preventing projected prices from breaching government-guaranteed floor levels. |
| **Architectural** | Database connectivity failures during field demonstrations | Low | Moderate | Engineered a **dual-mode persistence architecture**: connects to PostgreSQL when available and falls back automatically to an embedded local store. |

---

### 4.4 Hardware and Software Resource Requirements

#### Hardware Specification
- **Development & Training Workstation:** Intel Core i7-12700H CPU (14 cores, 20 threads @ 4.7 GHz), 16 GB DDR5 4800 MHz RAM, 512 GB NVMe SSD.
- **Client Testing Devices:** Desktop/Laptop browsers (Chrome 120+, Firefox 120+, Edge), Mobile responsive viewport (360px to 1080px).

#### Software Specification
- **Frontend Environment:** Node.js v18.17+, React 18.2.0, Vite 5.1.4, Tailwind CSS 3.4.1, Lucide React Icons.
- **Backend API Gateway:** Node.js Express 4.18+, JWT (`jsonwebtoken`), Multer 1.4.5, Zod 3.22+.
- **Machine Learning Microservice:** Python 3.10 / 3.11, FastAPI 0.110+, Uvicorn 0.28+, scikit-learn 1.4.1, NumPy 1.26+, Pillow 10.2+.
- **Data Persistence:** PostgreSQL 15, Redis 7 (optional cache), embedded local storage fallback.

