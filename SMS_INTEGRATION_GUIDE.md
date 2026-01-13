# SMS Integration Guide

This guide explains how to integrate SMS providers for sending OTP notifications.

## Current Setup

The auth service includes a **pluggable notification system** that supports multiple SMS providers:

- ✅ **Console Logger** (Development - currently active)
- ✅ **Twilio** (Production-ready)
- ✅ **AWS SNS** (Production-ready)
- ✅ **Mock Provider** (Testing)

## Architecture

```
AuthService.sendOtp()
    ↓
NotificationService.sendOTP()
    ↓
SMS Provider (Twilio/AWS SNS/Console)
    ↓
User's Phone
```

## Option 1: Twilio (Recommended for Most Use Cases)

### Why Twilio?
- ✅ Easy to set up
- ✅ Good documentation
- ✅ Pay-as-you-go pricing
- ✅ Reliable delivery
- ✅ Support for 180+ countries

### Setup Steps

1. **Create Twilio Account**
   ```
   https://www.twilio.com/try-twilio
   ```

2. **Install Twilio SDK**
   ```bash
   npm install twilio
   ```

3. **Add Environment Variables**

   Edit `.env`:
   ```bash
   # Twilio Configuration
   TWILIO_ACCOUNT_SID="your_account_sid"
   TWILIO_AUTH_TOKEN="your_auth_token"
   TWILIO_PHONE_NUMBER="+1234567890"
   SMS_PROVIDER="twilio"
   ```

4. **Activate Twilio Provider**

   Edit `src/services/notification.service.ts`:
   ```typescript
   // Uncomment Twilio import and initialization
   const twilio = require('twilio');
   this.client = twilio(
     process.env.TWILIO_ACCOUNT_SID,
     process.env.TWILIO_AUTH_TOKEN
   );

   // Uncomment the sendSMS implementation
   await this.client.messages.create({
     body: message,
     from: process.env.TWILIO_PHONE_NUMBER,
     to: phone,
   });
   ```

5. **Update config/env.ts** (add validation):
   ```typescript
   TWILIO_ACCOUNT_SID: z.string().optional(),
   TWILIO_AUTH_TOKEN: z.string().optional(),
   TWILIO_PHONE_NUMBER: z.string().optional(),
   SMS_PROVIDER: z.enum(['console', 'twilio', 'aws-sns']).default('console'),
   ```

### Test Twilio
```bash
curl -X POST http://localhost:3000/auth/send-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"+1234567890"}'
```

### Pricing
- **Free Trial**: $15.50 credit
- **SMS Cost**: ~$0.0075 per message (US)
- **International**: Varies by country

---

## Option 2: AWS SNS

### Why AWS SNS?
- ✅ Scales automatically
- ✅ Integrates well with AWS ecosystem
- ✅ Cost-effective for high volume
- ✅ Built-in retry logic

### Setup Steps

1. **Create AWS Account**
   ```
   https://aws.amazon.com/
   ```

2. **Install AWS SDK**
   ```bash
   npm install @aws-sdk/client-sns
   ```

3. **Configure AWS Credentials**

   Edit `.env`:
   ```bash
   # AWS SNS Configuration
   AWS_REGION="us-east-1"
   AWS_ACCESS_KEY_ID="your_access_key"
   AWS_SECRET_ACCESS_KEY="your_secret_key"
   SMS_PROVIDER="aws-sns"
   ```

4. **Activate AWS SNS Provider**

   Edit `src/services/notification.service.ts`:
   ```typescript
   // Uncomment AWS SDK import
   const { SNSClient, PublishCommand } = require('@aws-sdk/client-sns');

   // Initialize client
   this.snsClient = new SNSClient({
     region: process.env.AWS_REGION,
     credentials: {
       accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
       secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
     },
   });

   // Uncomment sendSMS implementation
   const command = new PublishCommand({
     Message: message,
     PhoneNumber: phone,
   });
   await this.snsClient.send(command);
   ```

5. **Set up IAM Permissions**

   Required IAM policy:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": [
           "sns:Publish"
         ],
         "Resource": "*"
       }
     ]
   }
   ```

### Test AWS SNS
```bash
curl -X POST http://localhost:3000/auth/send-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"+1234567890"}'
```

### Pricing
- **First 100 SMS**: Free (monthly)
- **After that**: $0.00645 per message (US)
- **International**: Varies by country

---

## Option 3: Other Popular Providers

### MessageBird
```bash
npm install messagebird
```

### Nexmo (Vonage)
```bash
npm install @vonage/server-sdk
```

### Plivo
```bash
npm install plivo
```

---

## Implementation: Custom Provider

Create a new provider class:

```typescript
// src/services/providers/custom-sms.provider.ts
import { NotificationProvider } from '../notification.service';

export class CustomSMSProvider implements NotificationProvider {
  async sendSMS(phone: string, message: string): Promise<void> {
    // Your custom SMS logic here
    const response = await fetch('https://your-sms-api.com/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: phone,
        message: message,
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to send SMS');
    }
  }
}
```

Then use it in `notification.service.ts`:
```typescript
import { CustomSMSProvider } from './providers/custom-sms.provider';

constructor() {
  if (env.server.nodeEnv === 'production') {
    this.provider = new CustomSMSProvider();
  }
}
```

---

## Dynamic Provider Selection

Update `notification.service.ts` constructor:

```typescript
constructor(provider?: NotificationProvider) {
  if (provider) {
    this.provider = provider;
  } else {
    const smsProvider = process.env.SMS_PROVIDER || 'console';

    switch (smsProvider) {
      case 'twilio':
        this.provider = new TwilioProvider();
        break;
      case 'aws-sns':
        this.provider = new AWSSNSProvider();
        break;
      case 'mock':
        this.provider = new MockProvider();
        break;
      default:
        this.provider = new ConsoleProvider();
    }
  }
}
```

---

## Testing

### Unit Tests
```typescript
import { MockProvider } from './notification.service';

describe('NotificationService', () => {
  it('should send OTP via mock provider', async () => {
    const mockProvider = new MockProvider();
    const service = new NotificationService(mockProvider);

    await service.sendOTP('+1234567890', '123456');

    const messages = mockProvider.getSentMessages();
    expect(messages).toHaveLength(1);
    expect(messages[0].phone).toBe('+1234567890');
  });
});
```

### Integration Test
```bash
# Send test OTP
curl -X POST http://localhost:3000/auth/send-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"YOUR_PHONE_NUMBER"}'

# Check your phone for SMS
```

---

## Best Practices

### 1. Rate Limiting
Already implemented at route level:
- 5 OTP requests per minute per IP

### 2. Message Templates
Customize in `notification.service.ts`:
```typescript
async sendOTP(phone: string, otp: string): Promise<void> {
  const message = `
[YourApp] Your verification code is: ${otp}
Valid for ${env.otp.expiryMinutes} minutes.
Do not share this code.
  `.trim();

  await this.provider.sendSMS(phone, message);
}
```

### 3. Error Handling
```typescript
try {
  await notificationService.sendOTP(phone, otp);
} catch (error) {
  console.error('SMS delivery failed:', error);
  // OTP is still stored and valid
  // User can retry or contact support
}
```

### 4. Delivery Tracking
Add a delivery status table:
```prisma
model SmsDelivery {
  id          String   @id @default(cuid())
  phone       String
  message     String
  status      String   // sent, delivered, failed
  provider    String   // twilio, aws-sns
  createdAt   DateTime @default(now())
  deliveredAt DateTime?
}
```

### 5. Cost Monitoring
Log SMS sends to track costs:
```typescript
await prisma.smsLog.create({
  data: {
    phone,
    provider: 'twilio',
    cost: 0.0075, // Track per-message cost
  },
});
```

---

## Troubleshooting

### SMS Not Received
1. Check phone number format (E.164: +[country][number])
2. Verify provider credentials
3. Check provider dashboard for delivery status
4. Ensure phone number is not blocked
5. Check spam folder (for some providers)

### Twilio Errors
```bash
# Check account status
curl -X GET 'https://api.twilio.com/2010-04-01/Accounts/YOUR_ACCOUNT_SID.json' \
  -u YOUR_ACCOUNT_SID:YOUR_AUTH_TOKEN
```

### AWS SNS Errors
```bash
# Check IAM permissions
aws sns publish --phone-number +1234567890 --message "Test"
```

---

## Production Checklist

- [ ] SMS provider credentials configured
- [ ] Environment variables secured (not in git)
- [ ] Rate limiting tested
- [ ] Message templates finalized
- [ ] International numbers tested
- [ ] Error handling verified
- [ ] Cost alerts set up
- [ ] Delivery monitoring enabled
- [ ] Fallback provider configured (optional)

---

## Quick Start Commands

```bash
# Install Twilio
npm install twilio

# Set environment variables
echo 'TWILIO_ACCOUNT_SID="AC..."' >> .env
echo 'TWILIO_AUTH_TOKEN="..."' >> .env
echo 'TWILIO_PHONE_NUMBER="+1234567890"' >> .env
echo 'SMS_PROVIDER="twilio"' >> .env

# Restart server
npm run dev

# Test
curl -X POST http://localhost:3000/auth/send-otp \
  -H "Content-Type: application/json" \
  -d '{"phone":"YOUR_PHONE"}'
```

---

## Support

- **Twilio**: https://support.twilio.com
- **AWS SNS**: https://docs.aws.amazon.com/sns/
- **Auth Service Issues**: Check server logs or contact support

---

**Current Status**: Using Console Provider (Development Mode)
**Next Step**: Choose a provider and follow setup instructions above
