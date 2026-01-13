import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { env } from '../config/env';

// Define log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// Define colors for each level
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'blue',
};

winston.addColors(colors);

// Define log format
const format = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss:ms' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json()
);

// Console format for development
const consoleFormat = winston.format.combine(
  winston.format.colorize({ all: true }),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf(
    (info) => `${info.timestamp} ${info.level}: ${info.message}${info.stack ? '\n' + info.stack : ''}`
  )
);

// Transports
const transports: winston.transport[] = [];

// Console transport (always enabled)
transports.push(
  new winston.transports.Console({
    format: env.server.nodeEnv === 'development' ? consoleFormat : format,
  })
);

// File transports (for production)
if (env.server.nodeEnv === 'production') {
  // Error logs
  transports.push(
    new DailyRotateFile({
      filename: 'logs/error-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      level: 'error',
      maxFiles: '30d',
      maxSize: '20m',
      format,
    })
  );

  // Combined logs
  transports.push(
    new DailyRotateFile({
      filename: 'logs/combined-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      maxFiles: '14d',
      maxSize: '20m',
      format,
    })
  );
}

// Create logger instance
const logger = winston.createLogger({
  level: env.server.nodeEnv === 'development' ? 'debug' : 'info',
  levels,
  format,
  transports,
  exitOnError: false,
});

// Stream for Morgan HTTP logging
export const stream = {
  write: (message: string) => {
    logger.http(message.trim());
  },
};

// Helper functions for structured logging
export const logAuth = {
  signup: (phone: string, success: boolean, userId?: string) => {
    logger.info('User signup', {
      event: 'auth.signup',
      phone: maskPhone(phone),
      success,
      userId,
      timestamp: new Date().toISOString(),
    });
  },

  login: (phone: string, method: 'otp' | 'passkey', success: boolean, userId?: string) => {
    logger.info('User login', {
      event: 'auth.login',
      phone: maskPhone(phone),
      method,
      success,
      userId,
      timestamp: new Date().toISOString(),
    });
  },

  otpSent: (phone: string, expiresIn: number) => {
    logger.info('OTP sent', {
      event: 'auth.otp.sent',
      phone: maskPhone(phone),
      expiresIn,
      timestamp: new Date().toISOString(),
    });
  },

  otpVerified: (phone: string, success: boolean) => {
    logger.info('OTP verification', {
      event: 'auth.otp.verified',
      phone: maskPhone(phone),
      success,
      timestamp: new Date().toISOString(),
    });
  },

  tokenRefreshed: (userId: string) => {
    logger.info('Token refreshed', {
      event: 'auth.token.refresh',
      userId,
      timestamp: new Date().toISOString(),
    });
  },

  logout: (userId: string) => {
    logger.info('User logout', {
      event: 'auth.logout',
      userId,
      timestamp: new Date().toISOString(),
    });
  },

  passkeySet: (userId: string) => {
    logger.info('Passkey set', {
      event: 'auth.passkey.set',
      userId,
      timestamp: new Date().toISOString(),
    });
  },

  failed: (event: string, reason: string, phone?: string, userId?: string) => {
    logger.warn('Auth operation failed', {
      event: `auth.${event}.failed`,
      reason,
      phone: phone ? maskPhone(phone) : undefined,
      userId,
      timestamp: new Date().toISOString(),
    });
  },
};

// Mask phone number for privacy (show last 4 digits)
function maskPhone(phone: string): string {
  if (phone.length <= 4) return phone;
  return phone.slice(0, -4).replace(/./g, '*') + phone.slice(-4);
}

export default logger;
