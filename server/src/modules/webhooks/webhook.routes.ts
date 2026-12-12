import { Router } from 'express';
import * as webhookController from './webhook.controller.js';

export const webhookRouter = Router();

webhookRouter.post('/:gateway', webhookController.handleWebhook);
