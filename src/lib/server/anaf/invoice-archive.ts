import { unzipSync } from 'fflate';
import { createHash } from 'node:crypto';
import { SaxesParser } from 'saxes';

import { normalizeCif } from './client.js';

const aggregate = 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2';
const basic = 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2';
const invoiceNamespace = 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2';
const creditNoteNamespace = 'urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2';
const decoder = new TextDecoder('utf-8', { fatal: true });
const maxArchiveBytes = 8 * 1024 * 1024;
const maxExpandedBytes = 16 * 1024 * 1024;

type PartyRole = 'AccountingCustomerParty' | 'AccountingSupplierParty';

type XmlElement = {
	children: XmlElement[];
	currency?: string;
	name: string;
	ns: string;
	text: string;
	unit?: string;
};

export class InvoiceArchiveError extends Error {
	constructor(readonly reason: 'archive_limit' | 'unsupported_invoice') {
		super('Cannot read the invoice archive');
	}
}

export async function collectInvoiceArchive(source: ReadableStream<Uint8Array>) {
	let size = 0;
	const limited = source.pipeThrough(
		new TransformStream<Uint8Array, Uint8Array>({
			transform(chunk, controller) {
				size += chunk.byteLength;
				if (size > maxArchiveBytes) throw new InvoiceArchiveError('archive_limit');
				controller.enqueue(chunk);
			}
		})
	);
	return new Uint8Array(await new Response(limited).arrayBuffer());
}

export function parseInvoiceArchive(archive: Uint8Array) {
	const { root, xml } = readInvoiceArchive(archive);
	return {
		digest: createHash('sha256').update(xml).digest('hex'),
		document: extractInvoice(root)
	};
}

export function readInvoiceForPrint(archive: Uint8Array) {
	const { root } = readInvoiceArchive(archive);
	const document = extractInvoice(root);
	const monetary = child(root, 'LegalMonetaryTotal');
	const tax = root.children
		.filter((node) => node.name === 'TaxTotal' && node.ns === aggregate)
		.map((node) => child(node, 'TaxAmount', basic))
		.find((amount) => amount?.currency === document.currency);

	return {
		...document,
		creditNote: root.name === 'CreditNote',
		customer: readPrintParty(root, 'AccountingCustomerParty'),
		dueDate: readText(root, 'DueDate') || readText(child(root, 'PaymentMeans'), 'PaymentDueDate'),
		supplier: readPrintParty(root, 'AccountingSupplierParty'),
		totals: {
			net: readText(monetary, 'TaxExclusiveAmount'),
			payable: readText(monetary, 'PayableAmount'),
			tax: tax?.text.trim(),
			withTax: readText(monetary, 'TaxInclusiveAmount')
		}
	};
}

function child(parent: undefined | XmlElement, name: string, ns = aggregate) {
	return parent?.children.find((node) => node.name === name && node.ns === ns);
}

function extractInvoice(root: XmlElement) {
	const number = readText(root, 'ID');
	const issueDate = readText(root, 'IssueDate');
	const currency = readText(root, 'DocumentCurrencyCode');
	const monetary = child(root, 'LegalMonetaryTotal');
	const total = readText(monetary, 'TaxInclusiveAmount') || readText(monetary, 'PayableAmount');
	if (
		!number ||
		!issueDate ||
		!/^\d{4}-\d{2}-\d{2}$/.test(issueDate) ||
		!currency ||
		!/^[A-Z]{3}$/.test(currency) ||
		!total ||
		!/^[+-]?\d+(?:\.\d+)?$/.test(total)
	)
		throw new InvoiceArchiveError('unsupported_invoice');
	return {
		currency,
		customer: readParty(root, 'AccountingCustomerParty'),
		issueDate,
		items: extractItems(root),
		number,
		supplier: readParty(root, 'AccountingSupplierParty'),
		total
	};
}

function extractItems(root: XmlElement) {
	const lineName = root.name === 'CreditNote' ? 'CreditNoteLine' : 'InvoiceLine';
	const quantityName = root.name === 'CreditNote' ? 'CreditedQuantity' : 'InvoicedQuantity';
	return root.children
		.filter((line) => line.name === lineName && line.ns === aggregate)
		.map((line, index) => {
			const item = child(line, 'Item');
			const price = child(line, 'Price');
			const quantity = child(line, quantityName, basic);
			return {
				description: readText(item, 'Description') || null,
				lineId: readText(line, 'ID') || null,
				name: readText(item, 'Name') || null,
				netAmount: readText(line, 'LineExtensionAmount') || null,
				position: index + 1,
				priceBaseQuantity: readText(price, 'BaseQuantity') || null,
				quantity: quantity?.text.trim() || null,
				sellerCode: readText(child(item, 'SellersItemIdentification'), 'ID') || null,
				unit: quantity?.unit || null,
				unitPrice: readText(price, 'PriceAmount') || null,
				vatRate: readText(child(item, 'ClassifiedTaxCategory'), 'Percent') || null
			};
		});
}

function isInvoice({ name, ns }: XmlElement) {
	return (
		(name === 'Invoice' && ns === invoiceNamespace) ||
		(name === 'CreditNote' && ns === creditNoteNamespace)
	);
}

function parseXml(xml: string) {
	const stack: XmlElement[] = [];
	const parser = new SaxesParser({ xmlns: true });
	let root: undefined | XmlElement;
	let elements = 0;
	parser.on('doctype', () => {
		throw new InvoiceArchiveError('unsupported_invoice');
	});
	parser.on('opentag', ({ attributes, local, uri }) => {
		elements++;
		if (stack.length >= 64 || elements > 100_000) throw new InvoiceArchiveError('archive_limit');
		const node: XmlElement = {
			children: [],
			currency: attributes.currencyID?.value,
			name: local,
			ns: uri,
			text: '',
			unit: attributes.unitCode?.value
		};
		const parent = stack.at(-1);
		if (parent) parent.children.push(node);
		else root = node;
		stack.push(node);
	});
	parser.on('closetag', () => {
		stack.pop();
	});
	parser.on('text', appendText);
	parser.on('cdata', appendText);
	parser.write(xml).close();
	return root;

	function appendText(text: string) {
		const node = stack.at(-1);
		if (node) node.text += text;
	}
}

function readInvoiceArchive(archive: Uint8Array) {
	if (archive.byteLength > maxArchiveBytes) throw new InvoiceArchiveError('archive_limit');
	let expanded = 0;
	let files = 0;
	try {
		const xmlFiles = unzipSync(archive, {
			filter({ name, originalSize }) {
				files++;
				if (files > 32) throw new InvoiceArchiveError('archive_limit');
				if (!name.toLowerCase().endsWith('.xml')) return false;
				expanded += originalSize;
				if (expanded > maxExpandedBytes) throw new InvoiceArchiveError('archive_limit');
				return true;
			}
		});
		let decodedBytes = 0;
		const invoices = [];
		for (const xml of Object.values(xmlFiles)) {
			decodedBytes += xml.byteLength;
			if (decodedBytes > maxExpandedBytes) throw new InvoiceArchiveError('archive_limit');
			const root = parseXml(decoder.decode(xml));
			if (root && isInvoice(root)) invoices.push({ root, xml });
		}
		if (invoices.length !== 1) throw new InvoiceArchiveError('unsupported_invoice');
		return invoices[0];
	} catch (error) {
		if (error instanceof InvoiceArchiveError) throw error;
		throw new InvoiceArchiveError('unsupported_invoice');
	}
}

function readParty(root: XmlElement, role: PartyRole) {
	const party = child(child(root, role), 'Party');
	const legal = child(party, 'PartyLegalEntity');
	const schemeCifs = party?.children
		.filter(({ name, ns }) => name === 'PartyTaxScheme' && ns === aggregate)
		.map((scheme) => normalizeCif(readText(scheme, 'CompanyID')));
	return {
		cif: schemeCifs?.find(Boolean) || normalizeCif(readText(legal, 'CompanyID')) || null,
		name: readText(legal, 'RegistrationName') || readText(child(party, 'PartyName'), 'Name') || null
	};
}

function readPrintParty(root: XmlElement, role: PartyRole) {
	const party = child(child(root, role), 'Party');
	const address = child(party, 'PostalAddress');
	const taxIds = party?.children
		.filter((node) => node.name === 'PartyTaxScheme' && node.ns === aggregate)
		.map((node) => readText(node, 'CompanyID'))
		.filter(Boolean);
	const { name } = readParty(root, role);
	return {
		address: [
			[readText(address, 'StreetName'), readText(address, 'AdditionalStreetName')]
				.filter(Boolean)
				.join(', '),
			readText(child(address, 'AddressLine'), 'Line') ?? '',
			[readText(address, 'PostalZone'), readText(address, 'CityName')].filter(Boolean).join(' '),
			[
				readText(address, 'CountrySubentity'),
				readText(child(address, 'Country'), 'IdentificationCode')
			]
				.filter(Boolean)
				.join(', ')
		].filter(Boolean),
		name,
		taxIds: [
			...new Set(
				[readText(child(party, 'PartyLegalEntity'), 'CompanyID'), ...(taxIds ?? [])].filter(Boolean)
			)
		].join(' · ')
	};
}

function readText(parent: undefined | XmlElement, name: string) {
	return child(parent, name, basic)?.text.trim();
}
