import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

const capturedTestEmails: EmailMessage[] = [];

function createTransporter(): Transporter | null {
  if (!env.SMTP_HOST || env.NODE_ENV === 'test') {
    return null;
  }

  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth:
      env.SMTP_USER && env.SMTP_PASS
        ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
        : undefined,
  });
}

let cachedTransporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (cachedTransporter === undefined) {
    cachedTransporter = createTransporter();
  }
  return cachedTransporter;
}

export async function sendEmail(message: EmailMessage): Promise<void> {
  if (env.NODE_ENV === 'test') {
    capturedTestEmails.push(message);
    return;
  }

  const transporter = getTransporter();
  if (!transporter) {
    // Development fallback without SMTP configured: emit structured log without secrets in production
    if (env.NODE_ENV === 'development') {
      console.info(`[mailer] To: ${message.to} | Subject: ${message.subject}`);
    }
    return;
  }

  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: message.to,
    subject: message.subject,
    html: message.html,
    text: message.text,
  });
}

export async function sendVerificationEmail(
  to: string,
  name: string,
  token: string
): Promise<void> {
  const verifyUrl = `${env.CLIENT_URL}/verify-email?token=${encodeURIComponent(token)}`;
  await sendEmail({
    to,
    subject: 'Verify your email address',
    text: `Hello ${name}, verify your email by opening: ${verifyUrl}`,
    html: `<p>Hello ${name},</p><p>Verify your email by clicking <a href="${verifyUrl}">Verify Email</a>. This link expires in 24 hours.</p>`,
  });
}

export async function sendPasswordResetEmail(
  to: string,
  name: string,
  token: string
): Promise<void> {
  const resetUrl = `${env.CLIENT_URL}/reset-password?token=${encodeURIComponent(token)}`;
  await sendEmail({
    to,
    subject: 'Reset your password',
    text: `Hello ${name}, reset your password using: ${resetUrl}`,
    html: `<p>Hello ${name},</p><p>Reset your password by clicking <a href="${resetUrl}">Reset Password</a>. This link expires in 15 minutes.</p>`,
  });
}

export async function sendOrderConfirmationEmail(
  to: string,
  name: string,
  orderNumber: string,
  grandTotalSmallestUnit: number
): Promise<void> {
  const formattedTotal = (grandTotalSmallestUnit / 100).toFixed(2);
  await sendEmail({
    to,
    subject: `Order Confirmed: ${orderNumber}`,
    text: `Hello ${name}, your order ${orderNumber} has been confirmed. Total paid: ${formattedTotal}.`,
    html: `<p>Hello ${name},</p><p>Your order <strong>${orderNumber}</strong> is confirmed. Total paid: <strong>${formattedTotal}</strong>.</p>`,
  });
}

export async function sendShippingNotificationEmail(
  to: string,
  name: string,
  orderNumber: string,
  courierName: string,
  trackingNumber: string
): Promise<void> {
  await sendEmail({
    to,
    subject: `Order Shipped: ${orderNumber}`,
    text: `Hello ${name}, your order ${orderNumber} has shipped via ${courierName}. Tracking number: ${trackingNumber}.`,
    html: `<p>Hello ${name},</p><p>Your order <strong>${orderNumber}</strong> has shipped via <strong>${courierName}</strong>. Tracking number: <strong>${trackingNumber}</strong>.</p>`,
  });
}

export async function sendDeliveryEmail(
  to: string,
  name: string,
  orderNumber: string
): Promise<void> {
  await sendEmail({
    to,
    subject: `Order Delivered: ${orderNumber}`,
    text: `Hello ${name}, your order ${orderNumber} has been delivered. You can now leave a verified-buyer review.`,
    html: `<p>Hello ${name},</p><p>Your order <strong>${orderNumber}</strong> has been delivered. You can now leave a verified-buyer review on your purchased items.</p>`,
  });
}

export async function sendRefundEmail(
  to: string,
  name: string,
  orderNumber: string,
  refundAmountSmallestUnit: number
): Promise<void> {
  const formattedAmount = (refundAmountSmallestUnit / 100).toFixed(2);
  await sendEmail({
    to,
    subject: `Refund Processed: ${orderNumber}`,
    text: `Hello ${name}, a refund of ${formattedAmount} for order ${orderNumber} has been initiated.`,
    html: `<p>Hello ${name},</p><p>A refund of <strong>${formattedAmount}</strong> for order <strong>${orderNumber}</strong> has been initiated.</p>`,
  });
}

export function getCapturedTestEmails(): readonly EmailMessage[] {
  return capturedTestEmails;
}

export function clearCapturedTestEmails(): void {
  capturedTestEmails.length = 0;
}
