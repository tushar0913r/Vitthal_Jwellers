import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import * as userController from './user.controller.js';
import { listAdminUsersSchema, suspendUserSchema } from './user.schema.js';

export const adminUserRouter = Router();

adminUserRouter.use(authenticate, authorize('admin'));

adminUserRouter.get('/', validate(listAdminUsersSchema), userController.listAdminUsers);

adminUserRouter.patch(
  '/:id/suspend',
  validate(suspendUserSchema),
  userController.toggleUserSuspension
);
