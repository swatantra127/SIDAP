# Smart IoT Data Analytics Platform (SIDAP)

## Overview

SIDAP is an enterprise-grade IoT data analytics platform that provides:

- **Real-time Data Ingestion**: Handle 100,000+ events per second
- **Intelligent Storage**: Hot/Cold storage architecture for cost optimization
- **Advanced Analytics**: ML-powered anomaly detection and predictive insights
- **Scalable Architecture**: Microservices-based design with Kubernetes orchestration
- **Real-time Dashboards**: React-based interactive visualizations
- **Smart Alerting**: Rule-based threshold monitoring with multiple notification channels

---

## Architecture Highlights

### Core Components

```
IoT Devices → API Gateway → Kafka → Microservices → MongoDB/S3
                                          ↓
                                    Redis Cache
                                          ↓
                                    React Dashboard
```

### Key Features

- **Microservices Architecture** - Independent, scalable services  
- **Event-Driven Design** - Kafka-based message streaming  
- **Multi-Tier Storage** - Redis (1hr) → MongoDB (30d) → S3 (5yr)  
- **Real-time Processing** - Sub-second data visualization  
- **Advanced Caching** - Multi-layer caching strategy  
- **ACID Compliance** - Where it matters (user data, transactions)  
- **Horizontal Scaling** - Kubernetes auto-scaling  
- **Observability** - Prometheus + Grafana + Jaeger  

## Quick Start

### Prerequisites

- **Docker** 20.10+
- **Docker Compose** 2.0+
- **Node.js** 18+
- **Python** 3.10+
- **kubectl** (for Kubernetes deployment)

### Local Development Setup

```bash
# Clone the repository
git clone https://github.com/yourusername/SIDAP.git
cd SIDAP

# Start all services with Docker Compose
docker-compose up -d

# Install frontend dependencies
cd frontend
npm install
npm run dev

# Access the dashboard
open http://localhost:3000
```

### Services will be available at:

- **Frontend**: http://localhost:3000
- **API Gateway**: http://localhost:8080
- **MongoDB**: localhost:27017
- **Redis**: localhost:6379
- **Kafka**: localhost:9092
- **Grafana**: http://localhost:3001

---

## Technology Stack

### Frontend
- **React 18** with TypeScript
- **Redux Toolkit** for state management
- **Recharts** for data visualization
- **TailwindCSS** for styling
- **Socket.io** for real-time updates

### Backend
- **Node.js** + Express (API Gateway, most microservices)
- **Python** + FastAPI (Analytics service)
- **Go** (Optional for high-performance services)

### Data Layer
- **MongoDB** - Hot storage (time-series collections)
- **Redis** - Caching and real-time data
- **PostgreSQL** - User/device metadata
- **AWS S3** - Cold storage
- **Apache Kafka** - Message streaming

### DevOps
- **Docker** & **Docker Compose**
- **Kubernetes** + Helm
- **Terraform** - Infrastructure as Code
- **Prometheus** + **Grafana** - Monitoring
- **ELK Stack** - Logging
- **Jaeger** - Distributed tracing

---

## Data Flow

### 1. Ingestion Pipeline
```
IoT Device → API Gateway (Auth + Rate Limit) 
           → Ingestion Service (Validate) 
           → Kafka (iot.raw-data)
           → Stream Processor
           → MongoDB + Redis
```

### 2. Query Pipeline
```
React Client → API Gateway 
             → Query Service
             → Redis Cache (HIT ✓) → Response
             → MongoDB (MISS) → Response
             → S3 + Athena (Historical) → Response
```

### 3. Alert Pipeline
```
Stream Processor → Alert Service (Rule Engine)
                 → Notification Service
                 → Email/SMS/Webhook → User
```

---

## Frontend Features

### Dashboard
- **Real-time Charts**: Live sensor data with auto-refresh
- **Aggregated Metrics**: Min/Max/Avg/Percentiles
- **Device Status**: Online/offline indicators
- **Time Range Filters**: Custom date range selection

### Alerts Panel
- **Active Alerts**: Real-time alert notifications
- **Alert History**: Historical alert log
- **Configuration**: Create/edit alert rules
- **Acknowledgment**: Mark alerts as resolved

### Analytics
- **Trend Analysis**: Historical data patterns
- **Anomaly Detection**: ML-powered outlier identification
- **Predictive Insights**: Forecast future trends
- **Custom Reports**: Generate downloadable reports

---

## Configuration

### Environment Variables

```bash
# API Gateway
PORT=8080
JWT_SECRET=your-secret-key
REDIS_URL=redis://localhost:6379

# MongoDB
MONGO_URI=mongodb://localhost:27017/sidap
MONGO_DB_NAME=sidap

# Kafka
KAFKA_BROKERS=localhost:9092
KAFKA_CLIENT_ID=sidap-client

# AWS S3
AWS_REGION=us-east-1
AWS_S3_BUCKET=sidap-cold-storage
AWS_ACCESS_KEY_ID=your-key
AWS_SECRET_ACCESS_KEY=your-secret

# Notifications
SENDGRID_API_KEY=your-sendgrid-key
TWILIO_ACCOUNT_SID=your-twilio-sid
TWILIO_AUTH_TOKEN=your-twilio-token
```

---

## Performance Targets

| Metric | Target Value |
|--------|--------------|
| Ingestion Rate | 100,000 events/sec |
| Query Latency (cached) | < 200ms |
| Query Latency (database) | < 1s |
| Cache Hit Rate | > 80% |
| System Uptime | 99.9% |
| Data Retention (Hot) | 30 days |
| Data Retention (Cold) | 5 years |

---

## Testing

### Run Unit Tests
```bash
npm run test
```

### Run Integration Tests
```bash
npm run test:integration
```

### Load Testing
```bash
# Using K6
k6 run tests/load/ingestion-test.js

# Simulate 1 million requests
./scripts/load-test.sh --requests 1000000 --rate 10000
```

---

## Deployment

### Docker Deployment
```bash
docker-compose -f docker-compose.prod.yml up -d
```

### Kubernetes Deployment
```bash
# Create namespace
kubectl create namespace sidap

# Deploy services
kubectl apply -f infrastructure/kubernetes/

# Check status
kubectl get pods -n sidap
```

### Terraform (AWS)
```bash
cd infrastructure/terraform/aws
terraform init
terraform plan
terraform apply
```

---

## Monitoring

### Metrics Dashboards
- **Grafana**: http://localhost:3001
  - System metrics (CPU, memory, network)
  - Application metrics (request rate, latency)
  - Business metrics (devices online, data ingestion rate)

### Logs
- **Kibana**: http://localhost:5601
  - Centralized logs from all services
  - Search and filter capabilities
  - Log analytics

### Tracing
- **Jaeger UI**: http://localhost:16686
  - End-to-end request traces
  - Performance bottleneck identification
  - Service dependency mapping


## Security

- **Authentication**: JWT-based with refresh tokens
- **Authorization**: Role-based access control (RBAC)data at rest
- **Rate Limiting**: Protect against DDoS attacks
- **Input Validation**: Zod schema validation
- **Security Headers**: Helmet.js middleware





