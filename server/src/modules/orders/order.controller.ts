import type { Request, Response } from 'express';
import type { AuthenticatedUser } from '../../types/express.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { AppError } from '../../utils/AppError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { streamOrderInvoicePdf } from '../../utils/pdfInvoice.js';
import type {
  AdminUpdateOrderStatusInput,
  CheckoutInput,
  ListAdminOrdersQuery,
  ListMyOrdersQuery,
} from './order.schema.js';
import * as orderService from './order.service.js';

function requireActor(req: Request): AuthenticatedUser {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
  }
  return req.user;
}

export const checkout = asyncHandler(async (req: Request, res: Response) => {
  const actor = requireActor(req);
  const input = req.body as CheckoutInput;
  const result = await orderService.checkoutOrder(actor.id, input);
  sendSuccess(res, 201, 'Checkout initialized', result);
});

export const listMyOrders = asyncHandler(async (req: Request, res: Response) => {
  const actor = requireActor(req);
  const query = req.query as unknown as ListMyOrdersQuery;
  const result = await orderService.listMyOrders(actor.id, query);
  sendSuccess(
    res,
    200,
    'Orders fetched',
    { orders: result.orders },
    {
      page: result.page,
      limit: result.limit,
      totalItems: result.totalItems,
      totalPages: result.totalPages,
    }
  );
});

export const getOrderById = asyncHandler(async (req: Request, res: Response) => {
  const actor = requireActor(req);
  const orderId = req.params.id ?? '';
  const order = await orderService.getOrderById(orderId, actor);
  sendSuccess(res, 200, 'Order fetched', { order });
});

export const cancelOrder = asyncHandler(async (req: Request, res: Response) => {
  const actor = requireActor(req);
  const orderId = req.params.id ?? '';
  const order = await orderService.cancelOrderByCustomer(orderId, actor);
  sendSuccess(res, 200, 'Order cancelled and refund initiated', { order });
});

export const downloadInvoice = asyncHandler(async (req: Request, res: Response) => {
  const actor = requireActor(req);
  const orderId = req.params.id ?? '';
  const order = await orderService.getPaidOrderForInvoice(orderId, actor);
  await streamOrderInvoicePdf(res, order);
});

export const listAdminOrders = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as ListAdminOrdersQuery;
  const result = await orderService.listAdminOrders(query);
  sendSuccess(
    res,
    200,
    'Admin orders fetched',
    { orders: result.orders },
    {
      page: result.page,
      limit: result.limit,
      totalItems: result.totalItems,
      totalPages: result.totalPages,
    }
  );
});

export const adminUpdateOrderStatus = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireActor(req);
    const orderId = req.params.id ?? '';
    const input = req.body as AdminUpdateOrderStatusInput;
    const order = await orderService.updateOrderStatusByAdmin(orderId, actor, input);
    sendSuccess(res, 200, 'Order status updated', { order });
  }
);
