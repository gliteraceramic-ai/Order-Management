import { useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useOrders } from '../context/OrdersContext';
import { GLITERA_LOGO_URL } from '../data/seedData';
import { PartyAccount, PurchaseOrder, TileCatalogOption } from '../types/orders';
import { BrandLogo } from './BrandLogo';

interface ResolvedPartyInfo {
  partyName: string;
  city: string;
  state: string;
  contactPerson: string;
  phoneNumber: string;
}

function resolvePartyInfo(
  order: PurchaseOrder,
  accounts: PartyAccount[]
): ResolvedPartyInfo {
  const matchedParty = accounts.find(
    (a) => a.name.toLowerCase() === order.accountName.toLowerCase()
  );
  const locationParts = order.location
    ? order.location.split(',').map((s) => s.trim())
    : [];
  const contactParts = order.shipTo.contact
    ? order.shipTo.contact.split('·').map((s) => s.trim())
    : [];

  return {
    partyName: matchedParty?.name || order.accountName || '—',
    city: matchedParty?.city || locationParts[0] || '—',
    state: matchedParty?.state || locationParts.slice(1).join(', ') || '—',
    contactPerson: matchedParty?.primaryContact || contactParts[0] || '—',
    phoneNumber: matchedParty?.phone || contactParts[1] || '—',
  };
}

function resolveLineItemSize(
  li: PurchaseOrder['lineItems'][number],
  tileCatalog: TileCatalogOption[]
): string {
  const catalogMatch = tileCatalog.find(
    (opt) =>
      opt.sku === li.sku || opt.label === li.name || opt.size === li.name
  );
  return catalogMatch?.size || li.name.split(' (')[0] || '—';
}

async function loadLogoDataUrl(
  url: string
): Promise<{ dataUrl: string; aspectRatio: number } | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);

    try {
      const rendered = await new Promise<{
        dataUrl: string;
        aspectRatio: number;
      } | null>((resolve) => {
        const img = new Image();
        const timer = window.setTimeout(() => resolve(null), 5000);

        img.onload = () => {
          window.clearTimeout(timer);
          try {
            const width = img.naturalWidth || 866;
            const height = img.naturalHeight || 215;
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(null);
              return;
            }
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            resolve({
              dataUrl: canvas.toDataURL('image/png'),
              aspectRatio: width / Math.max(1, height),
            });
          } catch {
            resolve(null);
          }
        };

        img.onerror = () => {
          window.clearTimeout(timer);
          resolve(null);
        };

        img.src = objectUrl;
      });

      if (rendered) return rendered;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }

    const fallbackDataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });

    if (fallbackDataUrl) {
      return { dataUrl: fallbackDataUrl, aspectRatio: 866 / 215 };
    }
    return null;
  } catch {
    return null;
  }
}

export function PrintableDocModal() {
  const { printDocRequest, closePrintDoc, accounts, tileCatalog } = useOrders();
  const [downloading, setDownloading] = useState(false);

  if (!printDocRequest) return null;

  const { title, orders, docType } = printDocRequest;

  const handleDownloadPdf = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: 'a4',
      });

      const logoAsset = await loadLogoDataUrl(GLITERA_LOGO_URL);
      const pageWidth = doc.internal.pageSize.getWidth();
      const marginX = 40;
      const contentWidth = pageWidth - marginX * 2;

      orders.forEach((order, index) => {
        if (index > 0) {
          doc.addPage();
        }

        const party = resolvePartyInfo(order, accounts);
        const docHeading =
          docType === 'packing-slip' ? 'PERFORMA ORDER' : 'BILL OF LADING';

        let cursorY = 44;

        // Top Header: Left Logo + Right Document Title / PO Number / Date
        if (logoAsset) {
          const logoHeight = 32;
          const logoWidth = Math.min(180, logoHeight * logoAsset.aspectRatio);
          doc.addImage(
            logoAsset.dataUrl,
            'PNG',
            marginX,
            cursorY + 4,
            logoWidth,
            logoHeight
          );
        } else {
          doc.setFillColor(34, 97, 79);
          doc.roundedRect(marginX, cursorY, 22, 22, 4, 4, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(14);
          doc.setTextColor(25, 32, 30);
          doc.text('Glitera Ceramic', marginX + 30, cursorY + 16);
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(92, 102, 99);
        doc.text(docHeading, pageWidth - marginX, cursorY + 8, {
          align: 'right',
        });

        doc.setFont('courier', 'bold');
        doc.setFontSize(15);
        doc.setTextColor(25, 32, 30);
        doc.text(order.poNumber, pageWidth - marginX, cursorY + 26, {
          align: 'right',
        });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(92, 102, 99);
        doc.text(
          `Date: ${order.orderDate || '—'}`,
          pageWidth - marginX,
          cursorY + 41,
          { align: 'right' }
        );

        cursorY += 62;

        // Party Details Box
        const boxHeight = 96;
        doc.setFillColor(245, 247, 246);
        doc.setDrawColor(213, 221, 217);
        doc.setLineWidth(0.75);
        doc.roundedRect(marginX, cursorY, contentWidth, boxHeight, 6, 6, 'FD');

        const padX = marginX + 14;
        const col1X = padX;
        const col2X = padX + contentWidth * 0.34;
        const col3X = padX + contentWidth * 0.67;

        // Row 1: Party name
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(92, 102, 99);
        doc.text('Party name', col1X, cursorY + 18);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11.5);
        doc.setTextColor(25, 32, 30);
        doc.text(party.partyName, col1X, cursorY + 34);

        // Row 2: City, State, Contact person
        const row2LabelY = cursorY + 54;
        const row2ValY = cursorY + 67;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(92, 102, 99);
        doc.text('City', col1X, row2LabelY);
        doc.text('State', col2X, row2LabelY);
        doc.text('Contact person', col3X, row2LabelY);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(25, 32, 30);
        doc.text(party.city, col1X, row2ValY);
        doc.text(party.state, col2X, row2ValY);
        doc.text(party.contactPerson, col3X, row2ValY);

        // Row 3: Phone number
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(92, 102, 99);
        doc.text('Phone number', col1X, cursorY + 84);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(25, 32, 30);
        doc.text(party.phoneNumber, col1X + 74, cursorY + 84);

        cursorY += boxHeight + 18;

        // Items Table: Item name, Size, Grade, Quantity
        const tableRows = order.lineItems.map((li) => [
          li.sku || '—',
          resolveLineItemSize(li, tileCatalog),
          li.expiryOrBatch || '—',
          `${li.allocatedQty} ${order.unitLabel}`,
        ]);

        autoTable(doc, {
          startY: cursorY,
          margin: { left: marginX, right: marginX },
          head: [['Item name', 'Size', 'Grade', 'Quantity']],
          body: tableRows,
          foot: [
            [
              {
                content: 'Total',
                colSpan: 3,
                styles: { fontStyle: 'bold', halign: 'left' },
              },
              {
                content: `${order.cases} ${order.unitLabel}`,
                styles: { fontStyle: 'bold', halign: 'right' },
              },
            ],
          ],
          theme: 'grid',
          styles: {
            font: 'helvetica',
            fontSize: 10,
            cellPadding: { top: 8, right: 10, bottom: 8, left: 10 },
            textColor: [25, 32, 30],
            lineColor: [213, 221, 217],
            lineWidth: 0.6,
          },
          headStyles: {
            fillColor: [245, 247, 246],
            textColor: [92, 102, 99],
            fontStyle: 'bold',
            fontSize: 9,
          },
          footStyles: {
            fillColor: [245, 247, 246],
            textColor: [25, 32, 30],
            fontStyle: 'bold',
            fontSize: 10,
          },
          columnStyles: {
            0: { font: 'courier' },
            3: { halign: 'right' },
          },
        });
      });

      const filePrefix =
        docType === 'packing-slip' ? 'Performa-Order' : 'Bill-of-Lading';
      const safeFilename =
        orders.length === 1
          ? `${filePrefix}-${orders[0].poNumber.replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`
          : `${filePrefix}s-${new Date().toISOString().slice(0, 10)}.pdf`;

      doc.save(safeFilename);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 bg-light-scrim/50 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closePrintDoc();
      }}
    >
      <div className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <header className="px-6 py-4 border-b border-light-outline-variant flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">
              print
            </span>
            <h2 id="print-modal-title" className="font-headline text-title-lg text-light-on-surface">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={closePrintDoc}
            aria-label="Close document preview"
            className="inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-6 overflow-y-auto flex flex-col gap-8">
          {orders.map((order, index) => {
            const party = resolvePartyInfo(order, accounts);

            return (
              <article
                key={order.id}
                className={`flex flex-col gap-5 ${
                  index > 0 ? 'pt-8 border-t-2 border-dashed border-light-outline-variant' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center">
                    <BrandLogo className="h-7 w-auto object-contain" />
                  </div>
                  <div className="text-right">
                    <p className="font-label text-label-md text-light-on-surface-variant">
                      {docType === 'packing-slip' ? 'PERFORMA ORDER' : 'BILL OF LADING'}
                    </p>
                    <p className="font-mono text-title-lg text-light-on-surface tabular-nums">
                      {order.poNumber}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      Date: {order.orderDate}
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 bg-light-surface-container-low rounded-DEFAULT border border-light-outline-variant p-4">
                  <div className="flex flex-col gap-0.5 sm:col-span-2 lg:col-span-3">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      Party name
                    </dt>
                    <dd className="font-title text-title-md text-light-on-surface">
                      {party.partyName}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      City
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface">
                      {party.city}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      State
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface">
                      {party.state}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      Contact person
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface">
                      {party.contactPerson}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      Phone number
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface tabular-nums">
                      {party.phoneNumber}
                    </dd>
                  </div>
                </dl>

                <div className="border border-light-outline-variant rounded-md overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">
                          Item name
                        </th>
                        <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">
                          Size
                        </th>
                        <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant">
                          Grade
                        </th>
                        <th className="px-4 py-2.5 font-label text-label-md text-light-on-surface-variant text-right">
                          Quantity
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {order.lineItems.map((li) => (
                        <tr key={li.id}>
                          <td className="px-4 py-2.5 font-mono text-mono-md text-light-on-surface">
                            {li.sku || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-body text-body-md text-light-on-surface">
                            {resolveLineItemSize(li, tileCatalog)}
                          </td>
                          <td className="px-4 py-2.5 font-body text-body-md text-light-on-surface-variant">
                            {li.expiryOrBatch || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-body text-body-md text-light-on-surface text-right tabular-nums whitespace-nowrap">
                            {li.allocatedQty} {order.unitLabel}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-light-surface-container-low border-t border-light-outline-variant">
                      <tr>
                        <td colSpan={3} className="px-4 py-2.5 font-title text-title-md text-light-on-surface">
                          Total
                        </td>
                        <td className="px-4 py-2.5 font-label text-label-lg text-light-on-surface text-right tabular-nums whitespace-nowrap">
                          {order.cases} {order.unitLabel}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </article>
            );
          })}
        </div>

        <footer className="px-6 py-4 border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-end gap-3 no-print">
          <button
            type="button"
            onClick={closePrintDoc}
            className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg hover:bg-light-surface-container cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container disabled:opacity-60 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            <span>{downloading ? 'Generating PDF...' : 'Print document'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
