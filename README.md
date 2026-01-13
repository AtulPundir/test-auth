# Auth Service - Production-Ready Authentication API

A production-ready authentication service built with **TypeScript**, **Node.js**, **Express**, **Prisma ORM**, **PostgreSQL**, and **Redis**. Features phone-based OTP authentication, passkey login, and role-based access control (RBAC).

## Features

- **Phone + OTP Authentication** (Primary)
- **Phone + Passkey Authentication** (Passwordless)
- **JWT-based Authentication** (Access + Refresh Tokens)
- **Role-Based Access Control** (USER, ADMIN)
- **Redis for OTP Storage** (Fast with TTL)
- **Rate Limiting** (Protect against brute force)
- **Input Validation** (Zod schemas)
- **Docker Ready** (PostgreSQL + Redis)
- **Production Security** (Helmet, CORS, bcrypt)
- **Graceful Shutdown** (Proper cleanup)
- **Health Check Endpoint**

## Tech Stack

- **Runtime**: Node.js 20+ with TypeScript
- **Framework**: Express.js
- **Database**: PostgreSQL 16
- **Cache**: Redis 7
- **ORM**: Prisma
- **Authentication**: JWT (jsonwebtoken)
- **Password Hashing**: bcrypt
- **Validation**: Zod
- **Security**: Helmet, CORS, express-rate-limit

## Quick Start

### Prerequisites

- Node.js 20+
- Docker & Docker Compose
- npm or yarn

### Setup

1. **Clone and navigate to the project**
   ```bash
   cd auth-service
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Create environment file**
   ```bash
   cp .env.example .env
   ```

4. **Start Docker services (PostgreSQL + Redis)**
   ```bash
   docker-compose up -d
   ```

5. **Generate Prisma Client and push schema**
   ```bash
   npx prisma generate
   npx prisma db push
   ```

6. **Start development server**
   ```bash
   npm run dev
   ```

**Or use the all-in-one setup command:**
```bash
npm run setup
```

The server will start on `http://localhost:3000`

## API Endpoints

### Public Endpoints

#### Send OTP
```bash
POST /auth/send-otp
Content-Type: application/json

{
  "phone": "+919876543210"
}

# Response
{
  "success": true,
  "data": {
    "message": "OTP sent successfully",
    "expiresIn": 300
  }
}
```

#### Verify OTP (Login/Signup)
```bash
POST /auth/verify-otp
Content-Type: application/json

{
  "phone": "+919876543210",
  "otp": "123456",
  "name": "John Doe"  # Required for new users
}

# Response
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGc...",
    "refreshToken": "eyJhbGc...",
    "user": {
      "id": "clx...",
      "phone": "+919876543210",
      "name": "John Doe",
      "role": "USER"
    }
  }
}
```

#### Signup (Sends OTP)
```bash
POST /auth/signup
Content-Type: application/json

{
  "phone": "+919876543210",
  "name": "John Doe"
}
```

#### Login with OTP (Sends OTP)
```bash
POST /auth/login-otp
Content-Type: application/json

{
  "phone": "+919876543210"
}
```

#### Login with Passkey
```bash
POST /auth/login-passkey
Content-Type: application/json

{
  "phone": "+919876543210",
  "passkey": "mySecurePasskey123"
}

# Response
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGc...",
    "refreshToken": "eyJhbGc...",
    "user": {
      "id": "clx...",
      "phone": "+919876543210",
      "name": "John Doe",
      "role": "USER"
    }
  }
}
```

#### Refresh Token
```bash
POST /auth/refresh
Content-Type: application/json

{
  "refreshToken": "eyJhbGc..."
}

# Response
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGc...",
    "refreshToken": "eyJhbGc..."
  }
}
```

### Protected Endpoints (Require Authentication)

Add the access token to the Authorization header:
```
Authorization: Bearer <accessToken>
```

#### Get Current User
```bash
GET /auth/me
Authorization: Bearer <accessToken>

# Response
{
  "success": true,
  "data": {
    "id": "clx...",
    "phone": "+919876543210",
    "name": "John Doe",
    "role": "USER",
    "status": "ACTIVE",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T00:00:00.000Z"
  }
}
```

#### Set Passkey
```bash
POST /auth/set-passkey
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "passkey": "mySecurePasskey123"
}

# Response
{
  "success": true,
  "data": {
    "message": "Passkey set successfully"
  }
}
```

#### Logout
```bash
POST /auth/logout
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "refreshToken": "eyJhbGc..."  # Optional, omit to logout from all devices
}

# Response
{
  "success": true,
  "data": {
    "message": "Logged out successfully"
  }
}
```

### Admin Endpoints (Require ADMIN Role)

#### Cleanup Expired OTPs
```bash
POST /auth/cleanup/otps
Authorization: Bearer <adminAccessToken>

# Response
{
  "success": true,
  "data": {
    "deleted": 42
  }
}
```

#### Cleanup Expired Tokens
```bash
POST /auth/cleanup/tokens
Authorization: Bearer <adminAccessToken>

# Response
{
  "success": true,
  "data": {
    "deleted": 15
  }
}
```

### Health Check
```bash
GET /health

# Response
{
  "success": true,
  "message": "Service is healthy",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "services": {
    "database": "connected",
    "redis": "connected"
  }
}
```

## Complete API Flow Examples

### Example 1: Signup Flow
```bash
# Step 1: Signup (sends OTP)
curl -X POST http://localhost:3000/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"phone":"+919876543210","name":"John Doe"}'

# Response: {"success":true,"data":{"message":"OTP sent successfully","expiresIn":300}}
# Check console for OTP (in production, sent via SMS)

# Step 2: Verify OTP (creates user + returns tokens)
curl -X POST http://localhost:3000/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"+919876543210","otp":"123456","name":"John Doe"}'

# Response: Returns accessToken, refreshToken, and user data
```

### Example 2: Login with OTP Flow
```bash
# Step 1: Request OTP
curl -X POST http://localhost:3000/auth/login-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"+919876543210"}'

# Step 2: Verify OTP
curl -X POST http://localhost:3000/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"+919876543210","otp":"123456"}'
```

### Example 3: Set Passkey + Login with Passkey
```bash
# Step 1: Set passkey (requires authentication)
curl -X POST http://localhost:3000/auth/set-passkey \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <accessToken>" \
  -d '{"passkey":"mySecurePasskey123"}'

# Step 2: Login with passkey (no OTP needed)
curl -X POST http://localhost:3000/auth/login-passkey \
  -H "Content-Type: application/json" \
  -d '{"phone":"+919876543210","passkey":"mySecurePasskey123"}'
```

### Example 4: Token Refresh Flow
```bash
# When access token expires, use refresh token
curl -X POST http://localhost:3000/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refreshToken":"<refreshToken>"}'
```

## Database Schema

### User Model
```prisma
model User {
  id            String        @id @default(cuid())
  phone         String        @unique
  name          String
  role          Role          @default(USER)
  passkeyHash   String?
  status        UserStatus    @default(ACTIVE)
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt
}
```

### RefreshToken Model
```prisma
model RefreshToken {
  id        String   @id @default(cuid())
  token     String   @unique
  userId    String
  expiresAt DateTime
  createdAt DateTime @default(now())
}
```

### OtpCode Model
```prisma
model OtpCode {
  id         String   @id @default(cuid())
  phone      String
  code       String
  expiresAt  DateTime
  used       Boolean  @default(false)
  createdAt  DateTime @default(now())
}
```

## Environment Variables

```bash
# Database
DATABASE_URL="postgresql://authuser:authpass@localhost:5432/auth-db"

# Redis
REDIS_URL="redis://localhost:6379"

# JWT
JWT_SECRET="your-super-secret-256-bit-key-change-this-in-production"
JWT_ACCESS_TOKEN_EXPIRY="15m"
JWT_REFRESH_TOKEN_EXPIRY="7d"

# OTP
PHONE_OTP_LENGTH=6
OTP_EXPIRY_MINUTES=5

# Server
PORT=3000
NODE_ENV=development

# Rate Limiting
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=5
```

## Production Deployment

### Build for Production
```bash
npm run build
npm start
```

### Docker Build
```bash
# Build image
docker build -t auth-service:latest .

# Run container
docker run -p 3000:3000 --env-file .env auth-service:latest
```

### Docker Compose (Full Stack)
```bash
docker-compose up -d
```

## Security Features

- **JWT with short-lived access tokens** (15 minutes)
- **Refresh tokens stored in database** (7 days)
- **bcrypt password hashing** (12 rounds)
- **Rate limiting** (5 OTP requests/min, 10 login attempts/min)
- **Input validation** (Zod schemas)
- **CORS protection**
- **Helmet security headers**
- **SQL injection protection** (Prisma ORM)
- **Redis TTL for OTPs** (auto-cleanup)

## Development

### Available Scripts
```bash
npm run dev          # Start development server with hot reload
npm run build        # Build TypeScript to JavaScript
npm start            # Start production server
npm run setup        # All-in-one setup command
npm run docker:up    # Start Docker services
npm run docker:down  # Stop Docker services
npm run prisma:generate  # Generate Prisma Client
npm run prisma:push      # Push schema to database
npm run prisma:studio    # Open Prisma Studio
```

### Prisma Commands
```bash
# View database in GUI
npx prisma studio

# Create migration
npx prisma migrate dev --name init

# Reset database
npx prisma migrate reset
```

## Project Structure

```
auth-service/
├── src/
│   ├── config/
│   │   ├── env.ts           # Environment configuration
│   │   ├── prisma.ts        # Prisma client
│   │   └── redis.ts         # Redis client
│   ├── controllers/
│   │   └── auth.controller.ts
│   ├── services/
│   │   └── auth.service.ts
│   ├── middleware/
│   │   ├── auth.middleware.ts
│   │   ├── roles.middleware.ts
│   │   ├── validation.middleware.ts
│   │   └── error.middleware.ts
│   ├── routes/
│   │   └── auth.routes.ts
│   ├── utils/
│   │   ├── jwt.ts
│   │   ├── otp.ts
│   │   └── errors.ts
│   ├── types/
│   │   └── index.ts
│   └── index.ts
├── prisma/
│   └── schema.prisma
├── docker-compose.yml
├── Dockerfile
├── .dockerignore
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

## Troubleshooting

### Database Connection Issues
```bash
# Check if PostgreSQL is running
docker ps | grep auth-db

# View logs
docker logs auth-db

# Restart database
docker-compose restart postgres
```

### Redis Connection Issues
```bash
# Check if Redis is running
docker ps | grep auth-redis

# Test Redis connection
docker exec -it auth-redis redis-cli ping

# Restart Redis
docker-compose restart redis
```

### Prisma Issues
```bash
# Regenerate Prisma Client
npx prisma generate

# Reset database (⚠️ deletes all data)
npx prisma migrate reset
```

## License

MIT

## Support

For issues and feature requests, please open an issue on GitHub.
