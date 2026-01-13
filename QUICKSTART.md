# Quick Start Guide

## One-Command Setup

```bash
./setup.sh
```

This will:
1. Install all dependencies
2. Create .env file
3. Start Docker (PostgreSQL + Redis)
4. Generate Prisma Client
5. Push database schema

## Start Development Server

```bash
npm run dev
```

Server runs on: http://localhost:3000

## Test the API

### Option 1: Automated Test Script
```bash
./test-api.sh
```

### Option 2: Manual cURL Commands

#### 1. Send OTP
```bash
curl -X POST http://localhost:3000/auth/send-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"+919876543210"}'
```

Check your terminal console for the OTP (it will be printed there).

#### 2. Verify OTP (Creates User + Returns Tokens)
```bash
curl -X POST http://localhost:3000/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"+919876543210","otp":"YOUR_OTP","name":"John Doe"}'
```

Save the `accessToken` and `refreshToken` from the response.

#### 3. Get Current User
```bash
curl -X GET http://localhost:3000/auth/me \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

#### 4. Set Passkey
```bash
curl -X POST http://localhost:3000/auth/set-passkey \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -d '{"passkey":"mySecurePasskey123"}'
```

#### 5. Login with Passkey (No OTP Needed!)
```bash
curl -X POST http://localhost:3000/auth/login-passkey \
  -H "Content-Type: application/json" \
  -d '{"phone":"+919876543210","passkey":"mySecurePasskey123"}'
```

#### 6. Refresh Token
```bash
curl -X POST http://localhost:3000/auth/refresh \
  -H "Content-Type: application/json" \
  -d '{"refreshToken":"YOUR_REFRESH_TOKEN"}'
```

#### 7. Logout
```bash
curl -X POST http://localhost:3000/auth/logout \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -d '{"refreshToken":"YOUR_REFRESH_TOKEN"}'
```

## Import Postman Collection

1. Open Postman
2. Click Import
3. Select `postman-collection.json`
4. Set variables:
   - `baseUrl`: http://localhost:3000
   - `accessToken`: (copy from verify-otp response)
   - `refreshToken`: (copy from verify-otp response)

## Useful Commands

```bash
# View database
npx prisma studio

# Check Docker services
docker-compose ps

# View logs
docker-compose logs -f

# Stop services
docker-compose down

# Restart services
docker-compose restart

# Clean everything
docker-compose down -v  # ⚠️ Deletes all data
```

## Complete Flow Example

```bash
# 1. Send OTP
curl -X POST http://localhost:3000/auth/send-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"+919876543210"}'

# 2. Check console for OTP (e.g., "123456")

# 3. Verify OTP + Create Account
curl -X POST http://localhost:3000/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"+919876543210","otp":"123456","name":"John Doe"}'

# Response will contain:
# {
#   "success": true,
#   "data": {
#     "accessToken": "eyJhbGc...",
#     "refreshToken": "eyJhbGc...",
#     "user": {
#       "id": "clx...",
#       "phone": "+919876543210",
#       "name": "John Doe",
#       "role": "USER"
#     }
#   }
# }

# 4. Use the accessToken for authenticated requests
export ACCESS_TOKEN="eyJhbGc..."

curl -X GET http://localhost:3000/auth/me \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

## Troubleshooting

### Port Already in Use
```bash
# Kill process on port 3000
lsof -ti:3000 | xargs kill -9

# Or change PORT in .env file
PORT=3001
```

### Database Connection Error
```bash
# Restart Docker services
docker-compose restart

# Check if services are running
docker-compose ps

# View logs
docker-compose logs postgres
docker-compose logs redis
```

### "Prisma Client not found"
```bash
npx prisma generate
```

## Environment Variables

Edit `.env` file to customize:

```bash
PORT=3000                    # Server port
JWT_SECRET="your-secret"     # Change in production!
OTP_EXPIRY_MINUTES=5        # OTP valid for 5 minutes
RATE_LIMIT_MAX_REQUESTS=5   # Max 5 OTP requests per minute
```

## Next Steps

1. ✅ Test all endpoints
2. ✅ Import Postman collection
3. ✅ Customize JWT secret for production
4. ✅ Integrate SMS provider (Twilio/AWS SNS) for real OTP delivery
5. ✅ Deploy to production (AWS/GCP/Azure)

## Production Deployment

### Build for Production
```bash
npm run build
npm start
```

### Docker Production Build
```bash
docker build -t auth-service:latest .
docker run -p 3000:3000 --env-file .env auth-service:latest
```

### Environment Setup for Production
```bash
# Generate secure JWT secret (256-bit)
openssl rand -base64 32

# Update .env with production values
NODE_ENV=production
JWT_SECRET="<generated-secret>"
DATABASE_URL="<production-db-url>"
REDIS_URL="<production-redis-url>"
```

## Support

- 📖 Full documentation: [README.md](README.md)
- 🐛 Report issues on GitHub
- 💬 Questions? Check the README troubleshooting section
