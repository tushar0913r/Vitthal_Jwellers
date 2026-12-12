import mongoose, { type HydratedDocument, Schema } from 'mongoose';
import type { PaymentGateway } from '../../config/payment.js';

export interface IWebhookEvent {
  eventId: string;
  gateway: PaymentGateway;
  eventType: string;
  processedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type WebhookEventDocument = HydratedDocument<IWebhookEvent>;

const webhookEventSchema = new Schema<IWebhookEvent>(
  {
    eventId: {
      type: String,
      required: true,
      trim: true,
    },
    gateway: {
      type: String,
      enum: ['RAZORPAY', 'STRIPE'],
      required: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    processedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

webhookEventSchema.index({ eventId: 1 }, { unique: true });

export const WebhookEvent = mongoose.model<IWebhookEvent>(
  'WebhookEvent',
  webhookEventSchema
);
