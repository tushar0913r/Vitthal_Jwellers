import { Router } from 'express';
import * as productController from './product.controller.js';

export const categoryRouter = Router();

categoryRouter.get('/', productController.listPublicCategories);
