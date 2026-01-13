#!/bin/bash

# API Testing Script
# Tests all auth endpoints

BASE_URL="http://localhost:3000"
PHONE="+919876543210"
NAME="John Doe"

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${BLUE}🧪 Auth Service API Tests${NC}"
echo -e "${BLUE}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""

# Test 1: Health Check
echo -e "${YELLOW}Test 1: Health Check${NC}"
echo -e "GET $BASE_URL/health"
curl -s -X GET "$BASE_URL/health" | jq .
echo ""
echo ""

# Test 2: Send OTP
echo -e "${YELLOW}Test 2: Send OTP${NC}"
echo -e "POST $BASE_URL/auth/send-otp"
curl -s -X POST "$BASE_URL/auth/send-otp" \
  -H "Content-Type: application/json" \
  -d "{\"phone\":\"$PHONE\"}" | jq .
echo ""
echo -e "${GREEN}⚠️  Check server console for OTP code${NC}"
read -p "Enter OTP from console: " OTP
echo ""

# Test 3: Verify OTP (Signup)
echo -e "${YELLOW}Test 3: Verify OTP (creates user)${NC}"
echo -e "POST $BASE_URL/auth/verify-otp"
RESPONSE=$(curl -s -X POST "$BASE_URL/auth/verify-otp" \
  -H "Content-Type: application/json" \
  -d "{\"phone\":\"$PHONE\",\"otp\":\"$OTP\",\"name\":\"$NAME\"}")
echo "$RESPONSE" | jq .

# Extract tokens
ACCESS_TOKEN=$(echo "$RESPONSE" | jq -r '.data.accessToken')
REFRESH_TOKEN=$(echo "$RESPONSE" | jq -r '.data.refreshToken')
echo ""
echo ""

# Test 4: Get Current User
echo -e "${YELLOW}Test 4: Get Current User (authenticated)${NC}"
echo -e "GET $BASE_URL/auth/me"
curl -s -X GET "$BASE_URL/auth/me" \
  -H "Authorization: Bearer $ACCESS_TOKEN" | jq .
echo ""
echo ""

# Test 5: Set Passkey
echo -e "${YELLOW}Test 5: Set Passkey${NC}"
echo -e "POST $BASE_URL/auth/set-passkey"
curl -s -X POST "$BASE_URL/auth/set-passkey" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -d '{"passkey":"mySecurePasskey123"}' | jq .
echo ""
echo ""

# Test 6: Login with Passkey
echo -e "${YELLOW}Test 6: Login with Passkey${NC}"
echo -e "POST $BASE_URL/auth/login-passkey"
PASSKEY_RESPONSE=$(curl -s -X POST "$BASE_URL/auth/login-passkey" \
  -H "Content-Type: application/json" \
  -d "{\"phone\":\"$PHONE\",\"passkey\":\"mySecurePasskey123\"}")
echo "$PASSKEY_RESPONSE" | jq .

# Extract new tokens
ACCESS_TOKEN_2=$(echo "$PASSKEY_RESPONSE" | jq -r '.data.accessToken')
REFRESH_TOKEN_2=$(echo "$PASSKEY_RESPONSE" | jq -r '.data.refreshToken')
echo ""
echo ""

# Test 7: Refresh Token
echo -e "${YELLOW}Test 7: Refresh Token${NC}"
echo -e "POST $BASE_URL/auth/refresh"
curl -s -X POST "$BASE_URL/auth/refresh" \
  -H "Content-Type: application/json" \
  -d "{\"refreshToken\":\"$REFRESH_TOKEN_2\"}" | jq .
echo ""
echo ""

# Test 8: Logout
echo -e "${YELLOW}Test 8: Logout${NC}"
echo -e "POST $BASE_URL/auth/logout"
curl -s -X POST "$BASE_URL/auth/logout" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $ACCESS_TOKEN_2" \
  -d "{\"refreshToken\":\"$REFRESH_TOKEN_2\"}" | jq .
echo ""
echo ""

# Test 9: Try to access protected route after logout
echo -e "${YELLOW}Test 9: Access protected route after logout (should fail)${NC}"
echo -e "GET $BASE_URL/auth/me"
curl -s -X GET "$BASE_URL/auth/me" \
  -H "Authorization: Bearer $ACCESS_TOKEN_2" | jq .
echo ""
echo ""

echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}✅ All tests completed!${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo -e "${BLUE}📝 Summary:${NC}"
echo -e "   Access Token:  $ACCESS_TOKEN"
echo -e "   Refresh Token: $REFRESH_TOKEN"
echo ""
