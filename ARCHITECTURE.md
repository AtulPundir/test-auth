# Architecture Documentation

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Mobile/Web Client                       │
└───────────────────────┬─────────────────────────────────────┘
                        │ HTTP/HTTPS
                        │
┌───────────────────────▼─────────────────────────────────────┐
│                    Express.js Server                        │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  Middleware Stack                                     │  │
│  │  ├─ Helmet (Security Headers)                        │  │
│  │  ├─ CORS                                             │  │
│  │  ├─ Rate Limiting (5/min OTP, 10/min login)         │  │
│  │  ├─ Body Parser                                      │  │
│  │  └─ Error Handler                                    │  │
│  └───────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  Routes Layer                                         │  │
│  │  ├─ /auth/send-otp                                   │  │
│  │  ├─ /auth/verify-otp                                 │  │
│  │  ├─ /auth/login-passkey                              │  │
│  │  ├─ /auth/refresh                                    │  │
│  │  └─ /auth/logout                                     │  │
│  └───────────────────────────────────────────────────────┘  │
│                        │                                     │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  Controllers                                          │  │
│  │  └─ AuthController                                   │  │
│  └────────────────────┬──────────────────────────────────┘  │
│                        │                                     │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  Services (Business Logic)                            │  │
│  │  └─ AuthService                                       │  │
│  │     ├─ sendOtp()                                     │  │
│  │     ├─ verifyOtp()                                   │  │
│  │     ├─ loginWithPasskey()                            │  │
│  │     ├─ refreshToken()                                │  │
│  │     └─ logout()                                      │  │
│  └────────────────────┬──────────────────────────────────┘  │
└────────────────────────┼──────────────────────────────────┘
                         │
        ┌────────────────┴────────────────┐
        │                                 │
┌───────▼────────┐              ┌────────▼────────┐
│  PostgreSQL    │              │     Redis       │
│   (Auth DB)    │              │  (OTP Cache)    │
│                │              │                 │
│ ├─ users       │              │ ├─ otp:phone   │
│ ├─ refresh_    │              │ │   (TTL 5min) │
│ │  tokens      │              │ └─ session:*   │
│ └─ otp_codes   │              │                 │
└────────────────┘              └─────────────────┘
```

## Data Flow Diagrams

### 1. Signup + OTP Verification Flow

```
┌──────┐                    ┌────────┐                  ┌──────────┐                ┌───────┐
│Client│                    │ Server │                  │  Redis   │                │  DB   │
└──┬───┘                    └───┬────┘                  └────┬─────┘                └───┬───┘
   │                            │                            │                          │
   │ POST /auth/signup          │                            │                          │
   │ {phone, name}              │                            │                          │
   ├───────────────────────────>│                            │                          │
   │                            │                            │                          │
   │                            │ Check if user exists       │                          │
   │                            ├───────────────────────────────────────────────────────>│
   │                            │                            │                          │
   │                            │<───────────────────────────────────────────────────────┤
   │                            │                            │                          │
   │                            │ Generate OTP (6 digits)    │                          │
   │                            │                            │                          │
   │                            │ Store OTP with TTL (5min)  │                          │
   │                            ├───────────────────────────>│                          │
   │                            │                            │                          │
   │                            │ Save OTP to DB (backup)    │                          │
   │                            ├───────────────────────────────────────────────────────>│
   │                            │                            │                          │
   │ {success, expiresIn: 300}  │                            │                          │
   │<───────────────────────────┤                            │                          │
   │                            │                            │                          │
   │                            │ [Send SMS via Twilio/SNS]  │                          │
   │                            │                            │                          │
   │                            │                            │                          │
   │ POST /auth/verify-otp      │                            │                          │
   │ {phone, otp, name}         │                            │                          │
   ├───────────────────────────>│                            │                          │
   │                            │                            │                          │
   │                            │ Get OTP from Redis         │                          │
   │                            ├───────────────────────────>│                          │
   │                            │                            │                          │
   │                            │<───────────────────────────┤                          │
   │                            │                            │                          │
   │                            │ Validate OTP               │                          │
   │                            │                            │                          │
   │                            │ Delete OTP from Redis      │                          │
   │                            ├───────────────────────────>│                          │
   │                            │                            │                          │
   │                            │ Create user                │                          │
   │                            ├───────────────────────────────────────────────────────>│
   │                            │                            │                          │
   │                            │ Generate JWT tokens        │                          │
   │                            │                            │                          │
   │                            │ Store refresh token        │                          │
   │                            ├───────────────────────────────────────────────────────>│
   │                            │                            │                          │
   │ {accessToken, refreshToken,│                            │                          │
   │  user: {id, name, role}}   │                            │                          │
   │<───────────────────────────┤                            │                          │
```

### 2. Login with Passkey Flow

```
┌──────┐                    ┌────────┐                  ┌──────────┐
│Client│                    │ Server │                  │    DB    │
└──┬───┘                    └───┬────┘                  └────┬─────┘
   │                            │                            │
   │ POST /auth/login-passkey   │                            │
   │ {phone, passkey}           │                            │
   ├───────────────────────────>│                            │
   │                            │                            │
   │                            │ Find user by phone         │
   │                            ├───────────────────────────>│
   │                            │                            │
   │                            │<───────────────────────────┤
   │                            │                            │
   │                            │ bcrypt.compare(passkey,    │
   │                            │   passkeyHash)             │
   │                            │                            │
   │                            │ Generate JWT tokens        │
   │                            │                            │
   │                            │ Store refresh token        │
   │                            ├───────────────────────────>│
   │                            │                            │
   │ {accessToken, refreshToken,│                            │
   │  user: {id, name, role}}   │                            │
   │<───────────────────────────┤                            │
```

### 3. Token Refresh Flow

```
┌──────┐                    ┌────────┐                  ┌──────────┐
│Client│                    │ Server │                  │    DB    │
└──┬───┘                    └───┬────┘                  └────┬─────┘
   │                            │                            │
   │ POST /auth/refresh         │                            │
   │ {refreshToken}             │                            │
   ├───────────────────────────>│                            │
   │                            │                            │
   │                            │ Verify JWT signature       │
   │                            │                            │
   │                            │ Find token in DB           │
   │                            ├───────────────────────────>│
   │                            │                            │
   │                            │<───────────────────────────┤
   │                            │                            │
   │                            │ Check expiry               │
   │                            │                            │
   │                            │ Delete old refresh token   │
   │                            ├───────────────────────────>│
   │                            │                            │
   │                            │ Generate new tokens        │
   │                            │                            │
   │                            │ Store new refresh token    │
   │                            ├───────────────────────────>│
   │                            │                            │
   │ {accessToken, refreshToken}│                            │
   │<───────────────────────────┤                            │
```

## Component Architecture

### 1. Middleware Pipeline

```
Request
  │
  ├─> Helmet (Security Headers)
  │     └─> X-Frame-Options, X-Content-Type-Options, etc.
  │
  ├─> CORS
  │     └─> Allow origins, credentials
  │
  ├─> Body Parser
  │     └─> Parse JSON/URL-encoded
  │
  ├─> Rate Limiter (Route-specific)
  │     ├─> OTP endpoints: 5 req/min
  │     └─> Login endpoints: 10 req/min
  │
  ├─> Validation Middleware (Zod)
  │     └─> Validate request body/query
  │
  ├─> Authentication Middleware (JWT)
  │     └─> Verify Bearer token
  │
  ├─> Authorization Middleware (RBAC)
  │     └─> Check user role
  │
  └─> Route Handler
        │
        └─> Controller
              │
              └─> Service
                    │
                    └─> Database/Redis
```

### 2. Service Layer Architecture

```
AuthService
│
├─ sendOtp()
│  ├─> OtpUtils.generateOtp()
│  ├─> Redis.setex() [TTL: 5min]
│  └─> Prisma.otpCode.create() [backup]
│
├─ verifyOtp()
│  ├─> Redis.get() [fast path]
│  ├─> Prisma.otpCode.findFirst() [fallback]
│  ├─> Prisma.user.create() [if new]
│  └─> generateTokens()
│
├─ loginWithPasskey()
│  ├─> Prisma.user.findUnique()
│  ├─> bcrypt.compare()
│  └─> generateTokens()
│
├─ refreshToken()
│  ├─> JwtUtils.verifyRefreshToken()
│  ├─> Prisma.refreshToken.findUnique()
│  ├─> Prisma.refreshToken.delete() [old]
│  └─> generateTokens()
│
└─ logout()
   └─> Prisma.refreshToken.deleteMany()
```

## Database Schema

```
┌─────────────────────────────────────────┐
│              users                      │
├─────────────────────────────────────────┤
│ id            String   PK   cuid()      │
│ phone         String   UNIQUE           │
│ name          String                    │
│ role          Role     DEFAULT USER     │
│ passkeyHash   String?                   │
│ status        Status   DEFAULT ACTIVE   │
│ createdAt     DateTime                  │
│ updatedAt     DateTime                  │
└───────┬─────────────────────────────────┘
        │
        │ 1:N
        │
┌───────▼─────────────────────────────────┐
│         refresh_tokens                  │
├─────────────────────────────────────────┤
│ id            String   PK   cuid()      │
│ token         String   UNIQUE           │
│ userId        String   FK -> users.id   │
│ expiresAt     DateTime                  │
│ createdAt     DateTime                  │
└─────────────────────────────────────────┘

┌─────────────────────────────────────────┐
│           otp_codes                     │
├─────────────────────────────────────────┤
│ id            String   PK   cuid()      │
│ phone         String                    │
│ code          String                    │
│ expiresAt     DateTime                  │
│ used          Boolean  DEFAULT false    │
│ createdAt     DateTime                  │
│ userId        String?  FK -> users.id   │
└─────────────────────────────────────────┘
```

## Redis Schema

```
Key Pattern: otp:{phone}
Value: "123456" (6-digit OTP)
TTL: 300 seconds (5 minutes)

Example:
  Key:   "otp:+919876543210"
  Value: "847291"
  TTL:   300
```

## Security Architecture

### 1. Authentication Flow

```
┌─────────────────────────────────────────────────────┐
│                  JWT Token Strategy                 │
├─────────────────────────────────────────────────────┤
│                                                     │
│  Access Token (Short-lived: 15min)                 │
│  ├─ Payload: {userId, phone, role}                 │
│  ├─ Algorithm: HS256                               │
│  ├─ Signature: HMAC-SHA256(secret)                 │
│  └─ Usage: API authentication                      │
│                                                     │
│  Refresh Token (Long-lived: 7d)                    │
│  ├─ Payload: {userId}                              │
│  ├─ Algorithm: HS256                               │
│  ├─ Stored: Database (can be revoked)             │
│  └─ Usage: Get new access token                   │
│                                                     │
└─────────────────────────────────────────────────────┘
```

### 2. Role-Based Access Control

```
┌──────────────────────────────────────────┐
│            RBAC Hierarchy                │
├──────────────────────────────────────────┤
│                                          │
│              ┌──────────┐                │
│              │  ADMIN   │                │
│              └────┬─────┘                │
│                   │                      │
│                   │ inherits             │
│                   │                      │
│              ┌────▼─────┐                │
│              │   USER   │                │
│              └──────────┘                │
│                                          │
│  ADMIN can access:                       │
│  ├─ All USER endpoints                   │
│  ├─ /auth/cleanup/otps                   │
│  └─ /auth/cleanup/tokens                 │
│                                          │
│  USER can access:                        │
│  ├─ /auth/me                             │
│  ├─ /auth/set-passkey                    │
│  └─ /auth/logout                         │
│                                          │
└──────────────────────────────────────────┘
```

### 3. Rate Limiting Strategy

```
┌─────────────────────────────────────────────┐
│          Rate Limiting Rules                │
├─────────────────────────────────────────────┤
│                                             │
│  OTP Endpoints (send-otp, signup):          │
│  └─ 5 requests per minute per IP            │
│                                             │
│  Login Endpoints (login-*):                 │
│  └─ 10 requests per minute per IP           │
│                                             │
│  General API:                               │
│  └─ No limit (rely on JWT expiry)           │
│                                             │
│  Implementation:                            │
│  └─ express-rate-limit middleware           │
│                                             │
└─────────────────────────────────────────────┘
```

## Deployment Architecture

### Development

```
┌────────────────────────────────────────┐
│         Local Development              │
├────────────────────────────────────────┤
│                                        │
│  ┌──────────────┐                     │
│  │   ts-node    │ (Hot reload)        │
│  │   (npm run   │                     │
│  │     dev)     │                     │
│  └──────┬───────┘                     │
│         │                              │
│         ├─> localhost:3000             │
│         │                              │
│  ┌──────▼───────┐   ┌──────────────┐  │
│  │ PostgreSQL   │   │    Redis     │  │
│  │   (Docker)   │   │   (Docker)   │  │
│  └──────────────┘   └──────────────┘  │
│                                        │
└────────────────────────────────────────┘
```

### Production

```
┌─────────────────────────────────────────────────────┐
│              Production Deployment                  │
├─────────────────────────────────────────────────────┤
│                                                     │
│  ┌─────────────────┐                               │
│  │  Load Balancer  │                               │
│  │   (Nginx/ALB)   │                               │
│  └────────┬────────┘                               │
│           │                                         │
│  ┌────────▼────────┐                               │
│  │  Auth Service   │ (Multiple instances)          │
│  │   Containers    │                               │
│  └────────┬────────┘                               │
│           │                                         │
│  ┌────────▼────────┐   ┌──────────────┐            │
│  │   PostgreSQL    │   │    Redis     │            │
│  │   (Managed)     │   │  (Managed)   │            │
│  │   RDS/Cloud     │   │  ElastiCache │            │
│  └─────────────────┘   └──────────────┘            │
│                                                     │
└─────────────────────────────────────────────────────┘
```

## Performance Characteristics

```
┌──────────────────────────────────────────────────┐
│         Performance Metrics                      │
├──────────────────────────────────────────────────┤
│                                                  │
│  OTP Generation & Storage:                       │
│  └─ Redis: ~5ms                                  │
│  └─ Database backup: ~50ms                       │
│                                                  │
│  OTP Verification:                               │
│  └─ Redis lookup: ~5ms                           │
│  └─ Database fallback: ~50ms                     │
│                                                  │
│  JWT Operations:                                 │
│  └─ Token generation: ~10ms                      │
│  └─ Token verification: ~5ms                     │
│                                                  │
│  Database Operations:                            │
│  └─ Simple query: ~10-30ms                       │
│  └─ Complex query: ~50-100ms                     │
│                                                  │
│  Passkey Operations:                             │
│  └─ bcrypt hash: ~100ms (intentionally slow)     │
│  └─ bcrypt compare: ~100ms (intentionally slow)  │
│                                                  │
│  Full Auth Flow (OTP):                           │
│  └─ Send OTP: ~50-100ms                          │
│  └─ Verify OTP: ~150-200ms                       │
│                                                  │
│  Full Auth Flow (Passkey):                       │
│  └─ Login: ~150-200ms                            │
│                                                  │
└──────────────────────────────────────────────────┘
```

## Scalability Patterns

```
┌────────────────────────────────────────────────┐
│          Horizontal Scaling                    │
├────────────────────────────────────────────────┤
│                                                │
│  Stateless Architecture:                       │
│  ├─ No session state in memory                 │
│  ├─ JWT tokens (client-side state)             │
│  └─ Redis for shared state (OTPs)              │
│                                                │
│  Database Scaling:                             │
│  ├─ Read replicas for auth checks              │
│  ├─ Connection pooling (Prisma)                │
│  └─ Indexes on phone, token fields             │
│                                                │
│  Redis Scaling:                                │
│  ├─ Redis Cluster for high availability        │
│  ├─ Separate instances per service             │
│  └─ TTL-based auto-cleanup                     │
│                                                │
│  Application Scaling:                          │
│  ├─ Multiple Node.js instances                 │
│  ├─ Docker containers                          │
│  └─ Kubernetes orchestration                   │
│                                                │
└────────────────────────────────────────────────┘
```

## Error Handling Architecture

```
┌────────────────────────────────────────────────┐
│          Error Handling Flow                   │
├────────────────────────────────────────────────┤
│                                                │
│  Application Error                             │
│         │                                      │
│         ├─> AppError (Operational)             │
│         │   ├─> BadRequestError (400)          │
│         │   ├─> UnauthorizedError (401)        │
│         │   ├─> ForbiddenError (403)           │
│         │   ├─> NotFoundError (404)            │
│         │   ├─> ConflictError (409)            │
│         │   └─> TooManyRequestsError (429)     │
│         │                                      │
│         └─> Unexpected Error (500)             │
│             └─> Log + Generic message          │
│                                                │
│  Error Response Format:                        │
│  {                                             │
│    "success": false,                           │
│    "error": "ErrorType",                       │
│    "message": "Human-readable message",        │
│    "errors": [...] // Optional (validation)    │
│  }                                             │
│                                                │
└────────────────────────────────────────────────┘
```

---

**Architecture Version**: 1.0.0
**Last Updated**: January 2026
**Technology Stack**: TypeScript, Node.js, Express, Prisma, PostgreSQL, Redis
