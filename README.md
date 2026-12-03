# 🛡️ FAIR Risk Management Platform

Enterprise FAIR risk management tool with AI-assisted 6-step wizard UI for cyber risk quantification.

## 📋 Overview

This platform implements the **FAIR (Factor Analysis of Information Risk)** methodology for enterprise cyber risk assessment, enabling organizations to quantify financial impact from threats with Monte Carlo simulation.

### Key Features
- **6-step FAIR risk wizard**: Org & Context → Scenario → TEF → Vulnerability → Loss Magnitude → Controls & Simulation
- **AI-assisted suggestions** at each step with confidence scoring, provenance, and source attribution
- **Monte Carlo simulation**: 10k iterations in <3s via BullMQ + Redis async queue
- **Multi-tenant architecture**: org_id data isolation with Azure AD authentication and RBAC
- **Control library**: FAIR-compliant reduction factors (0-1 scale) for MFA, EDR, DLP, Zero Trust, etc.
- **Audit trail**: Complete logging of all user actions and system events for compliance
- **Semi-autonomous FAIR Agent**: 6-step agent workflow with mandatory human review, contradiction detection, org learning

### Technology Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 18 + TypeScript + Vite + React Hook Form + Zod + Recharts |
| **Authentication** | Azure AD MSAL Browser + MSAL React |
| **State Management** | TanStack React Query |
| **Backend** | Express.js + TypeScript |
| **Database** | PostgreSQL with Prisma ORM |
| **Queue** | BullMQ + Redis (async simulation jobs) |
| **Simulation** | Monte Carlo engine with control reduction factors |
| **Containerization** | Docker Compose / Kubernetes |

### Architecture

```
┌─────────────────┐      ┌────────────────────┐
│   Web Frontend  │◄────►│     API Server     │
│  (React + Vite) │      │  (Express + Prisma)│
└─────────────────┘      └────────────────────┘
         │                   │
         ▼                   ▼
  ┌─────────────┐      ┌─────────────────┐
  │  Redis      │◄────►│ BullMQ Queue    │
  │  (6379)     │      │ (simulation)    │
  └─────────────┐      └─────────────────┘
                │
                ▼
         ┌─────────────┐
         │ PostgreSQL  │
         │ (fairrisk)  │
         └─────────────┘
```

### Quick Start

```bash
# 1. Install dependencies
pnpm install

# 2. Generate Prisma client & push schema
cd packages/api && pnpm db:generate && pnpm db:push

# 3. Start all services (Docker recommended)
docker-compose up -d

# 4. Wait for services to be healthy:
#    - PostgreSQL on port 5432
#    - Redis on port 6379
#    - API on port 3000
#    - Web on port 5173

# 5. Configure .env files (see below)
# 6. Register Azure AD application
# 7. Access at http://localhost:5173
```

### 📁 Project Structure

```
risky/
├── packages/
│   ├── api/              # Express.js backend
│   │   ├── src/
│   │   │   ├── services/     # Business logic services
│   │   │   ├── middleware/   # Auth + RBAC middleware
│   │   │   ├── routes/       # API endpoints
│   │   │   └── sim-worker.service.ts  # BullMQ worker
│   │   ├── prisma/           # Prisma schema + migrations
│   │   ├── Dockerfile
│   │   └── package.json
│   │
│   └── web/              # React frontend
│       ├── src/
│       │   ├── components/     # UI components + AssessmentWizard
│       │   ├── services/       # API client + AI + Audit
│       │   ├── App.tsx         # SPA with MSAL auth
│       │   ├── main.tsx        # Entry point
│       │   └── index.css       # Tailwind base styles
│       ├── vite.config.ts
│       ├── tailwind.config.js
│       └── package.json
│
├── docker-compose.yml      # PostgreSQL + Redis + API + Web
├── package.json            # Root workspace scripts
└── README.md               # This file
```

### 🐳 Docker Compose

```bash
docker-compose up -d
```

Services:
- **postgres**: PostgreSQL 15 on port 5432
- **redis**: Redis 7 on port 6379 (BullMQ queue)
- **api**: Node.js Express on port 3000
- **web**: Vite React on port 5173

### 🔐 Environment Variables

Create `.env` files in both `packages/api/` and `packages/web/`.

#### API `.env`
```env
# Server
PORT=3000
NODE_ENV=development

# Database
DATABASE_URL=postgresql://fairrisk:fairrisk@localhost:5432/fairrisk?schema=public

# JWT Authentication
JWT_SECRET=fair-risk-secret-change-in-production

# Azure AD (Entra ID)
AZURE_AD_CLIENT_ID=your-azure-client-id
AZURE_AD_CLIENT_SECRET=your-azure-client-secret
AZURE_AD_TENANT_ID=your-azure-tenant-id
AZURE_AD_TOKEN_URL=https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token
AZURE_AD_REDIRECT_URI=http://localhost:5173/auth/callback

# Frontend URL (for CORS)
FRONTEND_URL=http://localhost:5173

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
```

#### Web `.env`
```env
# API Configuration
VITE_API_URL=http://localhost:3000

# Azure AD
VITE_AZURE_AD_CLIENT_ID=your-azure-client-id
VITE_AZURE_AD_TENANT_ID=your-azure-tenant-id
VITE_AZURE_AD_REDIRECT_URI=http://localhost:5173/auth/callback
```

### 📦 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET /health` | Health check |
| `GET /api/auth/login` | Get Azure AD login URL |
| `GET /api/auth/callback` | OAuth callback handler |
| `GET /api/risk-assessments/:orgId` | List assessments |
| `GET /api/risk-assessments/:orgId/:assessmentId` | Get assessment details |
| `POST /api/risk-assessments/:orgId` | Create new assessment |
| `PATCH /api/risk-assessments/:orgId/:assessmentId` | Update assessment (step progression) |
| `POST /api/simulation/start/:assessmentId` | Queue Monte Carlo simulation |
| `GET /api/simulation/status/:jobId` | Get simulation status/results |
| `POST /api/ai/suggest` | Get AI suggestions per step |
| `POST /api/agent/assessments/start` | Start agent assessment |
| `POST /api/agent/assessments/status/:jobId` | Poll agent status |
| `POST /api/agent/assessments/:jobId/review` | Submit human review |

### 🎯 Wizard Flow

The 6-step assessment wizard:

1. **Org & Context** - Industry, purpose, scope
2. **Scenario** - Threat type + actor
3. **TEF** - Threat Event Frequency (Min/Likely/Max)
4. **Vulnerability** - Probability + threat capability
5. **Loss Magnitude** - Financial impact (NGN) + event type
6. **Controls & Simulation** - Security controls + run simulation

AI suggestions appear at each step with:
- **Type**: Suggestion category
- **Value**: Recommended value
- **Confidence**: High/Medium/Low
- **Basis**: Source/provenance data
- **Provenance**: Cited references (SIEM, VAPT, industry benchmarks)
- **Action**: Accept/Dismiss

### 📊 Simulation Results

After running Monte Carlo simulation, results include:
- **ALE (Annualized Loss Expectancy)**: Mean, Min, Max values
- **Distribution chart**: Recharts histogram of 10k+ iterations
- **Expected Loss**: Projected financial impact
- **Risk Score**: Normalized 0-10 scale
- **ROI Analysis**: Cost vs. mitigation savings
- **Mitigation recommendations**: Based on control effectiveness

### 🏗️ Control Library

Pre-defined FAIR control reduction factors:

| Control | TEF Reduction | Vuln Reduction | Loss Reduction | Confidence |
|---------|--------------|---------------|---------------|------------|
| MFA | 15% | 30% | 10% | High |
| Email Filtering | 25% | 40% | 15% | High |
| EDR | 10% | 40% | 30% | High |
| DLP | 5% | 35% | 60% | Medium |
| Sandboxing | 10% | 45% | 20% | Medium |
| Zero Trust | 30% | 50% | 40% | High |
| WAF | 20% | 55% | 15% | High |
| Network Segmentation | 15% | 40% | 35% | High |
| Security Awareness | 10% | 50% | 5% | Medium |
| PAM | 20% | 65% | 25% | High |
| Immutable Backup | 0% | 0% | 70% | High |
| SIEM/SOAR | 5% | 20% | 25% | Medium |

### 🛡️ Security & Compliance

- **org_id isolation**: All data scoped by organization
- **Azure AD RBAC**: Role-based access control (ASSESSOR, ADMIN, VIEWER)
- **Audit trail**: All actions logged with user, timestamp, and IP
- **No hardcoded secrets**: All config via environment variables
- **Input validation**: Zod schema validation at every step
- **No popups/alerts**: Clean UI without modal disruptions

### 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### 📄 License

MIT License - Copyright (c) 2024 FAIR Risk Platform

### 🙏 Acknowledgments

- FAIR Institute for risk methodology
- NIST for cybersecurity frameworks
- Verizon DBIR for threat data
- Gartner for market research
- Microsoft Azure AD for authentication

---

**🛡️ FAIR Risk Platform - Quantifying cyber risk with scientific rigor**

Generated automatically from design system v1.0