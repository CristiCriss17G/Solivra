import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import {
	collectInvoiceArchive,
	parseInvoiceArchive,
	readInvoiceForPrint
} from './invoice-archive.js';

const invoice = `<?xml version="1.0" encoding="UTF-8"?>
<doc:Invoice xmlns:doc="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:a="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:b="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <b:ID>00042</b:ID><b:IssueDate>2026-12-01</b:IssueDate><b:DocumentCurrencyCode>RON</b:DocumentCurrencyCode>
  <a:AccountingSupplierParty><a:Party>
    <a:PartyName><b:Name>Nume comercial</b:Name></a:PartyName>
    <a:PartyLegalEntity><b:RegistrationName>Emitent &amp; Fii</b:RegistrationName></a:PartyLegalEntity>
    <a:PartyTaxScheme><b:CompanyID>RO001234</b:CompanyID></a:PartyTaxScheme>
  </a:Party></a:AccountingSupplierParty>
  <a:AccountingCustomerParty><a:Party>
    <a:PartyName><b:Name><![CDATA[Destinatar Test]]></b:Name></a:PartyName>
  </a:Party></a:AccountingCustomerParty>
  <a:LegalMonetaryTotal>
    <b:TaxInclusiveAmount currencyID="RON">123.40</b:TaxInclusiveAmount>
    <b:PayableAmount currencyID="RON">12.00</b:PayableAmount>
  </a:LegalMonetaryTotal>
  <a:InvoiceLine>
    <b:ID>006</b:ID><b:InvoicedQuantity unitCode="H87">2.000</b:InvoicedQuantity>
    <b:LineExtensionAmount currencyID="RON">100.40</b:LineExtensionAmount>
    <a:Item><b:Description>Descriere &amp; detalii</b:Description><b:Name>Produs Test</b:Name>
      <a:SellersItemIdentification><b:ID>SKU-001</b:ID></a:SellersItemIdentification>
      <a:ClassifiedTaxCategory><b:Percent>0</b:Percent></a:ClassifiedTaxCategory>
    </a:Item>
    <a:Price><b:PriceAmount currencyID="RON">50.200</b:PriceAmount><b:BaseQuantity>1</b:BaseQuantity></a:Price>
  </a:InvoiceLine>
</doc:Invoice>`;

const signature = '<Signature xmlns="http://www.w3.org/2000/09/xmldsig#"/>';

describe('UBL invoice archive', () => {
	it('extracts party names, fiscal IDs and monetary text from the UBL document', async () => {
		const zip = zipSync({ '1.xml': strToU8(signature), '2.XML': strToU8(invoice) });
		const bytes = await collectInvoiceArchive(new Response(zip).body!);
		expect(bytes).toEqual(zip);
		expect(parseInvoiceArchive(bytes).document).toEqual({
			currency: 'RON',
			customer: { cif: null, name: 'Destinatar Test' },
			issueDate: '2026-12-01',
			items: [
				{
					description: 'Descriere & detalii',
					lineId: '006',
					name: 'Produs Test',
					netAmount: '100.40',
					position: 1,
					priceBaseQuantity: '1',
					quantity: '2.000',
					sellerCode: 'SKU-001',
					unit: 'H87',
					unitPrice: '50.200',
					vatRate: '0'
				}
			],
			number: '00042',
			supplier: { cif: '001234', name: 'Emitent & Fii' },
			total: '123.40'
		});
	});

	it('preserves signed values and line order in UBL credit notes', () => {
		const creditNote = invoice
			.replaceAll('doc:Invoice', 'doc:CreditNote')
			.replace('Invoice-2', 'CreditNote-2')
			.replaceAll('InvoiceLine', 'CreditNoteLine')
			.replaceAll('InvoicedQuantity', 'CreditedQuantity')
			.replace('>2.000<', '>-2.000<')
			.replace('>100.40<', '>-100.40<');
		const line = creditNote.match(/<a:CreditNoteLine>[\s\S]+?<\/a:CreditNoteLine>/)?.[0] ?? '';
		const archive = zipSync({
			'credit.xml': strToU8(creditNote.replace('</doc:CreditNote>', `${line}</doc:CreditNote>`))
		});
		const document = readInvoiceForPrint(archive);
		expect(document.creditNote).toBe(true);
		expect(document.items).toMatchObject([
			{ lineId: '006', netAmount: '-100.40', position: 1, quantity: '-2.000' },
			{ lineId: '006', netAmount: '-100.40', position: 2, quantity: '-2.000' }
		]);
	});

	it('keeps printed amounts in the invoice currency and reads the original fiscal ID', () => {
		const detailed = invoice
			.replace(
				'<a:LegalMonetaryTotal>',
				`
				<a:TaxTotal><b:TaxAmount currencyID="EUR">4.60</b:TaxAmount></a:TaxTotal>
				<a:TaxTotal><b:TaxAmount currencyID="RON">23.00</b:TaxAmount></a:TaxTotal>
				<a:LegalMonetaryTotal><b:TaxExclusiveAmount currencyID="RON">100.40</b:TaxExclusiveAmount>
			`
			)
			.replace(
				'<a:PartyName><b:Name>Nume comercial',
				`
				<a:PostalAddress><b:CityName>Iași</b:CityName></a:PostalAddress>
				<a:PartyName><b:Name>Nume comercial
			`
			);
		const document = readInvoiceForPrint(zipSync({ 'invoice.xml': strToU8(detailed) }));
		expect(document.supplier).toEqual({
			address: ['Iași'],
			name: 'Emitent & Fii',
			taxIds: 'RO001234'
		});
		expect(document.totals).toEqual({
			net: '100.40',
			payable: '12.00',
			tax: '23.00',
			withTax: '123.40'
		});
	});

	it('uses the XML digest independent of ZIP order or compression', () => {
		const a = zipSync({ '1.xml': strToU8(signature), '2.xml': strToU8(invoice) }, { level: 0 });
		const b = zipSync({ '1.xml': strToU8(signature), '2.xml': strToU8(invoice) }, { level: 9 });
		expect(a).not.toEqual(b);
		expect(parseInvoiceArchive(a).digest).toBe(parseInvoiceArchive(b).digest);
	});

	it('rejects ambiguous ZIPs and XML declaring a DTD', () => {
		const ambiguous = zipSync({ '1.xml': strToU8(invoice), '2.xml': strToU8(invoice) });
		expect(() => parseInvoiceArchive(ambiguous)).toThrow('Cannot read the invoice archive');
		const withDtd = invoice.replace('<doc:Invoice', '<!DOCTYPE Invoice><doc:Invoice');
		expect(() => parseInvoiceArchive(zipSync({ '1.xml': strToU8(withDtd) }))).toThrow(
			'Cannot read the invoice archive'
		);
	});
});
