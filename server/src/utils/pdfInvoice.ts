import type { Response } from 'express';
import PDFDocument from 'pdfkit';
import type { IOrder } from '../modules/orders/order.model.js';

function formatMoneyDisplay(amountSmallestUnit: number, currencySymbol: string): string {
  return `${currencySymbol}${(amountSmallestUnit / 100).toFixed(2)}`;
}

export async function streamOrderInvoicePdf(res: Response, order: IOrder): Promise<void> {
  const currencySymbol = order.paymentGateway === 'RAZORPAY' ? 'INR ' : 'USD ';

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="invoice-${order.orderNumber}.pdf"`
  );

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });

    doc.on('error', (err) => {
      reject(err instanceof Error ? err : new Error('PDF generation failed'));
    });
    res.on('finish', () => {
      resolve();
    });
    res.on('error', (err) => {
      reject(err instanceof Error ? err : new Error('PDF response stream failed'));
    });

    doc.pipe(res);

    doc.fontSize(20).text('TAX INVOICE', { align: 'left' });
    doc.moveDown(0.5);
    doc
      .fontSize(10)
      .text(`Order Number: ${order.orderNumber}`)
      .text(`Order Date: ${order.createdAt.toISOString().slice(0, 10)}`)
      .text(`Payment Gateway: ${order.paymentGateway}`)
      .text(`Payment Status: ${order.paymentStatus}`);

    doc.moveDown(1);
    doc.fontSize(12).text('Shipping Address', { underline: true });
    doc.fontSize(10).text(order.shippingAddress.fullName);
    doc.text(order.shippingAddress.line1);
    if (order.shippingAddress.line2) {
      doc.text(order.shippingAddress.line2);
    }
    doc.text(
      `${order.shippingAddress.city}, ${order.shippingAddress.state} ${order.shippingAddress.postalCode}`
    );
    doc.text(order.shippingAddress.country);
    doc.text(`Phone: ${order.shippingAddress.phone}`);

    doc.moveDown(1);
    doc.fontSize(12).text('Items', { underline: true });
    doc.moveDown(0.4);

    for (const item of order.items) {
      const lineTotal = item.unitPrice * item.quantity;
      doc
        .fontSize(10)
        .text(
          `${item.name} (SKU: ${item.sku}) x ${String(item.quantity)} @ ${formatMoneyDisplay(item.unitPrice, currencySymbol)} = ${formatMoneyDisplay(lineTotal, currencySymbol)}`
        );
    }

    doc.moveDown(1);
    doc.fontSize(12).text('Pricing Summary', { underline: true });
    doc
      .fontSize(10)
      .text(`Subtotal: ${formatMoneyDisplay(order.pricing.subtotal, currencySymbol)}`);
    if (order.pricing.discount > 0) {
      doc.text(
        `Discount${order.pricing.couponCode ? ` (${order.pricing.couponCode})` : ''}: -${formatMoneyDisplay(order.pricing.discount, currencySymbol)}`
      );
    }
    doc.text(`Tax: ${formatMoneyDisplay(order.pricing.tax, currencySymbol)}`);
    doc.text(
      `Shipping Fee: ${formatMoneyDisplay(order.pricing.shippingFee, currencySymbol)}`
    );
    doc.moveDown(0.3);
    doc
      .fontSize(12)
      .text(
        `Grand Total: ${formatMoneyDisplay(order.pricing.grandTotal, currencySymbol)}`
      );

    doc.end();
  });
}
