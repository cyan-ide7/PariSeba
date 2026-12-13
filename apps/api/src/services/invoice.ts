import PDFDocument from 'pdfkit';

export interface InvoicePdfItem {
  title: string;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
}

export interface InvoicePdfData {
  invoiceNumber: string;
  issuedAt: string;
  bookingCode: string;
  customerName?: string;
  addressText?: string;
  items: InvoicePdfItem[];
  subtotalPaise: number;
  discountPaise: number;
  visitingChargePaise: number;
  extrasPaise: number;
  gstPaise: number;
  totalPaise: number;
  gstBreakup: {
    taxableValuePaise: number;
    cgstPaise: number;
    sgstPaise: number;
    totalGstPaise: number;
  };
}

function formatInr(paise: number): string {
  return `INR ${(paise / 100).toFixed(2)}`;
}

/**
 * Generates a GST-compliant tax invoice PDF buffer using pdfkit.
 */
export async function generateGstInvoicePdf(invoiceData: InvoicePdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });
    doc.on('end', () => {
      resolve(Buffer.concat(chunks));
    });
    doc.on('error', (err: Error) => {
      reject(err);
    });

    doc.fontSize(20).text('PARISEVA HOME SERVICES', { align: 'left' });
    doc.fontSize(10).text('GST Tax Invoice', { align: 'left' });
    doc.moveDown(0.8);

    doc.fontSize(11);
    doc.text(`Invoice Number: ${invoiceData.invoiceNumber}`);
    doc.text(`Booking Code: ${invoiceData.bookingCode}`);
    doc.text(`Issued At (UTC): ${invoiceData.issuedAt}`);
    if (invoiceData.customerName) {
      doc.text(`Customer: ${invoiceData.customerName}`);
    }
    if (invoiceData.addressText) {
      doc.text(`Service Address: ${invoiceData.addressText}`);
    }
    doc.moveDown(1);

    doc.fontSize(12).text('Line Items', { underline: true });
    doc.moveDown(0.4);
    doc.fontSize(10);

    for (const item of invoiceData.items) {
      doc.text(
        `${item.title}  x${item.quantity}  @ ${formatInr(item.unitPricePaise)}  = ${formatInr(item.lineTotalPaise)}`,
      );
    }

    doc.moveDown(1);
    doc.fontSize(11);
    doc.text(`Subtotal: ${formatInr(invoiceData.subtotalPaise)}`);
    if (invoiceData.discountPaise > 0) {
      doc.text(`Discount: -${formatInr(invoiceData.discountPaise)}`);
    }
    if (invoiceData.visitingChargePaise > 0) {
      doc.text(`Visiting Charge: ${formatInr(invoiceData.visitingChargePaise)}`);
    }
    if (invoiceData.extrasPaise > 0) {
      doc.text(`Approved Extras: ${formatInr(invoiceData.extrasPaise)}`);
    }
    doc.moveDown(0.5);

    doc.fontSize(12).text('GST Breakup', { underline: true });
    doc.fontSize(10);
    doc.text(`Taxable Value: ${formatInr(invoiceData.gstBreakup.taxableValuePaise)}`);
    doc.text(`CGST: ${formatInr(invoiceData.gstBreakup.cgstPaise)}`);
    doc.text(`SGST: ${formatInr(invoiceData.gstBreakup.sgstPaise)}`);
    doc.text(`Total GST: ${formatInr(invoiceData.gstBreakup.totalGstPaise)}`);
    doc.moveDown(0.8);

    doc.fontSize(14).text(`Grand Total: ${formatInr(invoiceData.totalPaise)}`);
    doc.end();
  });
}
