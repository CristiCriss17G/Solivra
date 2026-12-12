import type {
	Content,
	ContentStack,
	ContentTable,
	TableCell,
	TDocumentDefinitions
} from 'pdfmake/interfaces';

import pdfMake from 'pdfmake/build/pdfmake.min.js';
import pdfFonts from 'pdfmake/build/vfs_fonts.js';
import { z } from 'zod';

import { invoiceUnitLabel } from '#lib/invoices/units.js';
import * as m from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';

import type { Database } from '../db/database.js';

import {
	collectInvoiceArchive,
	InvoiceArchiveError,
	readInvoiceForPrint
} from './invoice-archive.js';
import { getSavedArchive } from './invoice-storage.js';

type PrintInvoice = ReturnType<typeof readInvoiceForPrint>;
type PrintItem = PrintInvoice['items'][number];

const invoiceId = z.uuidv7();
const ink = '#182320';
const muted = '#4c5753';
const rule = '#c9cfcd';
const margin = 36;

pdfMake.addVirtualFileSystem(pdfFonts);
pdfMake.setUrlAccessPolicy(() => false);

export async function getInvoicePdf(
	db: Database,
	files: R2Bucket,
	viewer: App.Locals['user'],
	id: string
) {
	if (!invoiceId.safeParse(id).success) return { status: 404 } as const;
	const record = await getSavedArchive(db, viewer, id);
	if (!record) return { status: 404 } as const;
	const archive = await files.get(record.archiveKey);
	if (!archive) return { status: 404 } as const;

	try {
		const invoice = readInvoiceForPrint(await collectInvoiceArchive(archive.body));
		const bytes = await renderInvoicePdf(invoice, record.environment === 'test');
		const number = invoice.number
			.normalize('NFD')
			.replace(/\p{Mark}/gu, '')
			.replace(/[^\da-z]+/gi, '-')
			.replace(/^-|-$/g, '')
			.slice(0, 80);
		return { bytes, filename: `efactura-${number || id}.pdf`, status: 200 } as const;
	} catch (error) {
		if (error instanceof InvoiceArchiveError) {
			return { reason: error.reason, status: 422 } as const;
		}
		throw error;
	}
}

function itemRow(item: PrintItem, currency: string): TableCell[] {
	const price = item.unitPrice ? `${item.unitPrice} ${currency}` : '—';
	const unit = item.unit ? invoiceUnitLabel(item.unit) : '';
	return [
		{ color: muted, text: item.lineId || String(item.position) },
		{
			stack: [
				{ bold: true, text: item.name || item.description || '—' },
				...(item.name && item.description && item.description !== item.name
					? [{ color: muted, text: item.description }]
					: []),
				...(item.sellerCode
					? [{ color: muted, text: m.invoice_item_code({ code: item.sellerCode }) }]
					: [])
			]
		},
		{ alignment: 'right', text: [item.quantity ?? '—', unit].filter(Boolean).join('\n') },
		{
			alignment: 'right',
			text:
				item.priceBaseQuantity && item.unitPrice ? `${price}\n/ ${item.priceBaseQuantity}` : price
		},
		{ alignment: 'right', text: item.vatRate ? `${item.vatRate}%` : '—' },
		{ alignment: 'right', text: item.netAmount ? `${item.netAmount} ${currency}` : '—' }
	];
}

function itemTable({ currency, items }: PrintInvoice): ContentTable {
	const headings = [
		m.invoice_pdf_position(),
		m.invoice_pdf_description(),
		m.invoice_item_quantity(),
		m.invoice_item_price(),
		m.invoice_item_vat(),
		m.invoice_item_net()
	];
	return {
		fontSize: 9,
		layout: {
			fillColor: (row) => (row === 0 ? '#edf0ef' : null),
			hLineColor: () => rule,
			hLineWidth: (row) => (row === 0 ? 0 : 0.5),
			paddingBottom: () => 6,
			paddingTop: () => 6,
			vLineWidth: () => 0
		},
		table: {
			body: [
				headings.map((label, index): TableCell => ({
					alignment: index < 2 ? 'left' : 'right',
					bold: true,
					text: label
				})),
				...items.map((item) => itemRow(item, currency))
			],
			dontBreakRows: true,
			headerRows: 1,
			keepWithHeaderRows: 1,
			widths: [32, '*', 76, 80, 38, 77]
		}
	};
}

function partyBlock(label: string, party: PrintInvoice['supplier']): ContentStack {
	return {
		stack: [
			{ color: muted, fontSize: 9, margin: [0, 0, 0, 4], text: label },
			{ bold: true, fontSize: 11, text: party.name || '—' },
			...party.address.map((line) => ({ color: muted, text: line })),
			...(party.taxIds ? [{ text: m.invoice_pdf_tax_id({ id: party.taxIds }) }] : [])
		]
	};
}

function printDate(value: string) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
	const date = new Date(`${value}T00:00:00Z`);
	if (Number.isNaN(date.getTime())) return value;
	return new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium', timeZone: 'UTC' }).format(
		date
	);
}

async function renderInvoicePdf(invoice: PrintInvoice, testEnvironment: boolean) {
	const heading = invoice.creditNote
		? m.invoice_pdf_credit_note({ number: invoice.number })
		: m.invoice_number({ number: invoice.number });

	const content: Content[] = [
		{ bold: true, fontSize: 24, text: heading },
		{
			color: muted,
			margin: [0, 7, 0, 22],
			text: [
				m.invoice_pdf_issued({ date: printDate(invoice.issueDate) }),
				invoice.dueDate && m.invoice_pdf_due({ date: printDate(invoice.dueDate) }),
				testEnvironment && m.anaf_environment_test()
			]
				.filter(Boolean)
				.join('   ·   ')
		},
		{
			columnGap: 24,
			columns: [
				partyBlock(m.invoice_supplier(), invoice.supplier),
				partyBlock(m.invoice_customer(), invoice.customer)
			],
			margin: [0, 0, 0, 22]
		},
		invoice.items.length ? itemTable(invoice) : { color: muted, text: m.invoice_items_empty() },
		totalsBlock(invoice)
	];
	const definition: TDocumentDefinitions = {
		content,
		defaultStyle: { color: ink, font: 'Roboto', fontSize: 10, lineHeight: 1.16 },
		footer(page, pages) {
			return {
				color: muted,
				columns: [
					{ text: m.invoice_pdf_print_copy(), width: '*' },
					{ text: `${page} / ${pages}`, width: 'auto' }
				],
				fontSize: 8,
				margin: [margin, 12, margin, 0]
			};
		},
		info: { creator: 'Solivra', title: heading },
		language: getLocale(),
		pageMargins: [margin, 40, margin, 44],
		pageSize: 'A4'
	};
	return new Uint8Array(await pdfMake.createPdf(definition).getBuffer());
}

function totalsBlock({ currency, totals }: PrintInvoice): Content {
	const amounts = [
		{ amount: totals.net, label: m.invoice_pdf_net() },
		{ amount: totals.tax, label: m.invoice_item_vat() },
		{ amount: totals.withTax, bold: true, label: m.invoice_pdf_with_tax() },
		{ amount: totals.payable, bold: true, label: m.invoice_pdf_payable() }
	];
	return {
		layout: {
			hLineColor: () => rule,
			hLineWidth: (row) => (row === 0 ? 0.5 : 0),
			paddingBottom: () => 4,
			paddingTop: () => 4,
			vLineWidth: () => 0
		},
		margin: [0, 14, 0, 0],
		table: {
			body: amounts
				.filter(({ amount }) => amount)
				.map(({ amount, bold, label }): TableCell[] => [
					{ alignment: 'right', bold, text: label },
					{ alignment: 'right', bold, text: `${amount} ${currency}` }
				]),
			widths: ['*', 'auto']
		},
		unbreakable: true
	};
}
