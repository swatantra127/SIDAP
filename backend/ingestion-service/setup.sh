#!/bin/bash

# SIDAP Ingestion Service - Quick Setup Script
# This script sets up and tests the ingestion service

set -e

echo "🚀 SIDAP Ingestion Service Setup"
echo "================================"
echo ""

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check if .env exists
if [ ! -f .env ]; then
    echo -e "${YELLOW}⚠️  .env file not found${NC}"
    echo "Copying .env.example to .env..."
    cp .env.example .env
    echo -e "${GREEN}✅ Created .env file${NC}"
    echo -e "${YELLOW}📝 Please update .env with your configuration${NC}"
    echo ""
fi

# Check Node.js
echo "Checking Node.js..."
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js not found${NC}"
    echo "Please install Node.js >= 20.x"
    exit 1
fi
NODE_VERSION=$(node -v)
echo -e "${GREEN}✅ Node.js $NODE_VERSION${NC}"

# Check npm
echo "Checking npm..."
if ! command -v npm &> /dev/null; then
    echo -e "${RED}❌ npm not found${NC}"
    exit 1
fi
echo -e "${GREEN}✅ npm installed${NC}"

# Install dependencies
echo ""
echo "📦 Installing dependencies..."
npm install
echo -e "${GREEN}✅ Dependencies installed${NC}"

# Create logs directory
mkdir -p logs
echo -e "${GREEN}✅ Created logs directory${NC}"

# Check if Redis is running
echo ""
echo "Checking Redis..."
if redis-cli ping &> /dev/null; then
    echo -e "${GREEN}✅ Redis is running${NC}"
else
    echo -e "${YELLOW}⚠️  Redis is not running${NC}"
    echo "Please start Redis:"
    echo "  redis-server"
    echo "  or: docker run -d -p 6379:6379 redis:alpine"
fi

# Check if Kafka is running
echo ""
echo "Checking Kafka..."
if nc -zv localhost 9092 &> /dev/null; then
    echo -e "${GREEN}✅ Kafka is accessible${NC}"
else
    echo -e "${YELLOW}⚠️  Kafka is not accessible on localhost:9092${NC}"
    echo "Please start Kafka or update KAFKA_BROKERS in .env"
fi

# Check if Auth Service is running
echo ""
echo "Checking Auth Service..."
if curl -sf http://localhost:8082/health > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Auth Service is running${NC}"
else
    echo -e "${YELLOW}⚠️  Auth Service is not running on localhost:8082${NC}"
    echo "Please start the auth service or update AUTH_SERVICE_URL in .env"
fi

# Build TypeScript
echo ""
echo "🔨 Building TypeScript..."
npm run build
echo -e "${GREEN}✅ Build successful${NC}"

echo ""
echo -e "${GREEN}✅ Setup complete!${NC}"
echo ""
echo "🎯 Quick Start:"
echo "  1. Start the service:"
echo "     npm run dev"
echo ""
echo "  2. Test with curl:"
echo "     curl http://localhost:8081/health"
echo ""
echo "  3. Ingest data (requires API key from auth-service):"
echo "     curl -X POST http://localhost:8081/api/v1/data \\"
echo "       -H \"X-API-Key: YOUR_KEY\" \\"
echo "       -H \"Content-Type: application/json\" \\"
echo "       -d '{\"sensor_id\":\"test\",\"readings\":{\"temp\":25}}'"
echo ""
echo "📚 See IMPLEMENTATION_GUIDE.md for full documentation"
