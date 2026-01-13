# SMS Integration - Quick Start

## Current Status
✅ **Notification system is integrated and working**
📱 **Current mode**: Console logging (development)
🎯 **Ready for**: Production SMS providers

---

## 5-Minute Setup: Twilio

### 1. Sign up for Twilio (Free Trial)
```
https://www.twilio.com/try-twilio
→ Get $15.50 free credit
→ Copy: Account SID, Auth Token, Phone Number
```

### 2. Install & Configure
```bash
# Install Twilio
npm install twilio

# Add to .env
cat >> .env << 'EOF'

# SMS Provider (Twilio)
TWILIO_ACCOUNT_SID="ACxxxxxxxxxxxxx"
TWILIO_AUTH_TOKEN="your_auth_token"
TWILIO_PHONE_NUMBER="+1234567890"
SMS_PROVIDER="twilio"
EOF
```

### 3. Activate Twilio Provider

Edit `src/services/notification.service.ts`:

**Uncomment these lines** (around line 13-18):
```typescript
const twilio = require('twilio');
this.client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);
```

**Uncomment these lines** (around line 23-28):
```typescript
await this.client.messages.create({
  body: message,
  from: process.env.TWILIO_PHONE_NUMBER,
  to: phone,
});
```

### 4. Test
```bash
# Restart server
npm run dev

# Send test OTP to your phone
curl -X POST http://localhost:3000/auth/send-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"+YOUR_NUMBER"}'
```

---

## Alternative: AWS SNS

```bash
# Install AWS SDK
npm install @aws-sdk/client-sns

# Add to .env
echo 'AWS_REGION="us-east-1"' >> .env
echo 'AWS_ACCESS_KEY_ID="your_key"' >> .env
echo 'AWS_SECRET_ACCESS_KEY="your_secret"' >> .env
echo 'SMS_PROVIDER="aws-sns"' >> .env

# Uncomment AWS provider code in notification.service.ts
# Restart and test
```

---

## Keep Using Console (Development)

**Current setup** - no changes needed!
OTPs are logged to console and work perfectly for development/testing.

Check server logs:
```bash
tail -f /path/to/server.log | grep "📱 OTP"
```

---

## Provider Comparison

| Feature | Console | Twilio | AWS SNS |
|---------|---------|--------|---------|
| **Cost** | Free | $0.0075/SMS | $0.0065/SMS |
| **Setup Time** | 0 min | 5 min | 10 min |
| **Best For** | Development | Most apps | High volume |
| **Free Trial** | ✅ Always | ✅ $15.50 | ✅ 100 SMS/month |

---

## You're All Set!

The notification system is **already integrated** in your auth service:

✅ Code: [src/services/notification.service.ts](src/services/notification.service.ts)
✅ Usage: Automatic in `auth.service.ts`
✅ Docs: [SMS_INTEGRATION_GUIDE.md](SMS_INTEGRATION_GUIDE.md)

**For production**: Just follow the 5-minute setup above! 🚀
