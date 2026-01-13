#!/bin/bash

# Auth Service Setup Script
# This script sets up the entire auth service automatically

set -e  # Exit on error

echo "🚀 Starting Auth Service Setup..."
echo ""

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo -e "${RED}❌ Docker is not installed. Please install Docker first.${NC}"
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    echo -e "${RED}❌ Docker Compose is not installed. Please install Docker Compose first.${NC}"
    exit 1
fi

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js is not installed. Please install Node.js 20+ first.${NC}"
    exit 1
fi

echo -e "${BLUE}📦 Installing dependencies...${NC}"
npm install
echo -e "${GREEN}✅ Dependencies installed${NC}"
echo ""

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo -e "${BLUE}📝 Creating .env file from .env.example...${NC}"
    cp .env.example .env
    echo -e "${GREEN}✅ .env file created${NC}"
    echo ""
else
    echo -e "${GREEN}✅ .env file already exists${NC}"
    echo ""
fi

# Start Docker services
echo -e "${BLUE}🐳 Starting Docker services (PostgreSQL + Redis)...${NC}"
docker-compose up -d
echo -e "${GREEN}✅ Docker services started${NC}"
echo ""

# Wait for services to be ready
echo -e "${BLUE}⏳ Waiting for services to be ready...${NC}"
sleep 5

# Check if PostgreSQL is ready
echo -e "${BLUE}🔍 Checking PostgreSQL connection...${NC}"
for i in {1..30}; do
    if docker-compose exec -T postgres pg_isready -U authuser -d auth-db > /dev/null 2>&1; then
        echo -e "${GREEN}✅ PostgreSQL is ready${NC}"
        break
    fi
    if [ $i -eq 30 ]; then
        echo -e "${RED}❌ PostgreSQL failed to start${NC}"
        exit 1
    fi
    echo "   Waiting... ($i/30)"
    sleep 1
done
echo ""

# Check if Redis is ready
echo -e "${BLUE}🔍 Checking Redis connection...${NC}"
for i in {1..30}; do
    if docker-compose exec -T redis redis-cli ping > /dev/null 2>&1; then
        echo -e "${GREEN}✅ Redis is ready${NC}"
        break
    fi
    if [ $i -eq 30 ]; then
        echo -e "${RED}❌ Redis failed to start${NC}"
        exit 1
    fi
    echo "   Waiting... ($i/30)"
    sleep 1
done
echo ""

# Generate Prisma Client
echo -e "${BLUE}⚙️  Generating Prisma Client...${NC}"
npx prisma generate
echo -e "${GREEN}✅ Prisma Client generated${NC}"
echo ""

# Push database schema
echo -e "${BLUE}🗄️  Pushing database schema...${NC}"
npx prisma db push
echo -e "${GREEN}✅ Database schema pushed${NC}"
echo ""

# Final success message
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}🎉 Setup completed successfully!${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo -e "${BLUE}📋 Next steps:${NC}"
echo -e "   1. Start the development server:"
echo -e "      ${GREEN}npm run dev${NC}"
echo ""
echo -e "   2. Test the API:"
echo -e "      ${GREEN}curl http://localhost:3000/health${NC}"
echo ""
echo -e "   3. View database in Prisma Studio:"
echo -e "      ${GREEN}npx prisma studio${NC}"
echo ""
echo -e "${BLUE}📚 Available endpoints:${NC}"
echo -e "   Health Check:  ${GREEN}http://localhost:3000/health${NC}"
echo -e "   API Root:      ${GREEN}http://localhost:3000/${NC}"
echo -e "   Auth API:      ${GREEN}http://localhost:3000/auth/*${NC}"
echo ""
echo -e "${BLUE}🔧 Useful commands:${NC}"
echo -e "   View logs:     ${GREEN}docker-compose logs -f${NC}"
echo -e "   Stop services: ${GREEN}docker-compose down${NC}"
echo -e "   Restart:       ${GREEN}docker-compose restart${NC}"
echo ""
