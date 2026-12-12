import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { execFileSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { v7 as uuidv7 } from 'uuid';

import { runSql, signIn } from './fixtures.ts';

test.use({ locale: 'ro-RO' });

test('filters by company, exports the saved invoice as PDF and keeps the first decision', async ({
	baseURL,
	browser,
	page,
	request
}, testInfo) => {
	const memberContext = await browser.newContext({
		baseURL,
		locale: 'ro-RO',
		viewport: { height: 844, width: 390 }
	});
	const member = await memberContext.newPage();
	const email = `review-${uuidv7()}@example.com`;
	const north = { cif: randomInt(10_000_000, 50_000_000), id: uuidv7(), name: 'Atelier Nord' };
	const south = { cif: randomInt(50_000_000, 99_999_999), id: uuidv7(), name: 'Birou Sud' };
	const keep = uuidv7();
	const reject = uuidv7();
	const concurrent = uuidv7();
	const expired = uuidv7();
	const acceptBulk = [uuidv7(), uuidv7()];
	const rejectBulk = [uuidv7(), uuidv7()];
	const pendingDeletion = uuidv7();
	const fixtures = [
		keep,
		reject,
		concurrent,
		expired,
		...acceptBulk,
		...rejectBulk,
		pendingDeletion
	];
	const key = `${keep}.zip`;
	const pdfUrl = `/api/anaf/invoices/${keep}/pdf`;
	const archive = testInfo.outputPath(key);
	writeFileSync(archive, zipSync({ 'invoice.xml': strToU8(printInvoiceXml()) }));
	runR2('put', key, '--file', archive);
	try {
		await signIn(page, 'admin@example.com');
		await signIn(member, email);
		runSql(
			[
				...[north, south].map(
					({ cif, id, name }) =>
						`insert into anaf_entity (id, cif, environment, name) values ('${id}', '${cif}', 'test', '${name}')`
				),
				invoiceSql(keep, north, 'ATN 042'),
				invoiceSql(reject, north, 'ATN 043'),
				invoiceSql(concurrent, south, 'SUD 099'),
				invoiceSql(expired, south, 'SUD 098', Date.now() - 3_600_000),
				`insert into invoice_item (invoice_id, name, position) values ('${keep}', 'Consultanță', 1)`
			].join('; ')
		);

		expect((await request.get(pdfUrl)).status()).toBe(401);
		expect((await member.request.get(pdfUrl)).status()).toBe(403);
		runSql(`update user set approved_at = ${Date.now()} where email = '${email}'`);

		await member.goto('/invoices');
		const company = member.getByLabel('Firmă', { exact: true });
		await expect(company.getByRole('option', { name: /Atelier Nord/ })).toHaveCount(1);
		await expect(company.getByRole('option', { name: /Birou Sud/ })).toHaveCount(1);
		await expect(member.getByText('Factură SUD 098')).toHaveCount(0);
		await company.selectOption(north.id);
		await member.getByRole('button', { name: 'Filtrează' }).click();
		await expect(member).toHaveURL((url) => url.searchParams.get('entity') === north.id);
		await expect(company).toHaveValue(north.id);
		await expect(member.getByText('Factură SUD 099')).toHaveCount(0);
		await expect(member.getByText('Factură ATN 042')).toBeVisible();
		await member.screenshot({ path: testInfo.outputPath('invoice-review-mobile.png') });

		await member
			.getByRole('listitem')
			.filter({ hasText: 'Factură ATN 042' })
			.getByRole('link', { name: 'Detalii' })
			.click();
		await expect(member.getByText('Consultanță')).toBeVisible();
		expect(await member.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			390
		);
		await member.screenshot({ path: testInfo.outputPath('invoice-details-mobile.png') });
		const downloadEvent = member.waitForEvent('download');
		await member.getByRole('link', { name: 'Descarcă PDF' }).click();
		const download = await downloadEvent;
		expect(download.suggestedFilename()).toBe('efactura-SABLON-042.pdf');
		const pdf = testInfo.outputPath(download.suggestedFilename());
		await download.saveAs(pdf);
		expect(readFileSync(pdf).subarray(0, 5).toString('ascii')).toBe('%PDF-');

		await member.getByRole('button', { name: 'Acceptă factura' }).click();
		await expect(member.getByText(/Acceptată la/)).toBeVisible();
		const response = await member.request.get(pdfUrl);
		expect(response.status()).toBe(200);
		expect(response.headers()['cache-control']).toBe('private, no-store');
		expect(response.headers()['content-type']).toBe('application/pdf');
		await member.getByRole('main').getByRole('link', { exact: true, name: 'Arhivă' }).click();
		await expect(member).toHaveURL(
			(url) =>
				url.searchParams.get('view') === 'archive' && url.searchParams.get('entity') === north.id
		);
		await expect(company).toHaveValue(north.id);
		await expect(member.getByText('Factură ATN 042')).toBeVisible();
		await expect(member.getByText('Factură ATN 043')).toHaveCount(0);
		await member.getByLabel('Luna emiterii').selectOption('11');
		await member.getByLabel('Anul emiterii').fill('2026');
		await member.getByRole('button', { name: 'Filtrează' }).click();
		await expect(member.getByText('Factură ATN 042')).toHaveCount(0);
		await member.getByLabel('Luna emiterii').selectOption('12');
		await member.getByRole('button', { name: 'Filtrează' }).click();
		await expect(member.getByText('Factură ATN 042')).toBeVisible();

		await member.goto(`/invoices/${reject}?entity=${north.id}`);
		await expect(member.getByRole('button', { name: 'Confirmă refuzul' })).toBeHidden();
		await member.getByText('Refuză factura', { exact: true }).click();
		await member.getByRole('button', { name: 'Confirmă refuzul' }).click();
		await expect(member.getByText(/Factura a fost refuzată/)).toBeVisible();
		await expect(company).toHaveValue(north.id);
		await expect(member.getByText('Factură ATN 043')).toHaveCount(0);
		runSql(
			[...acceptBulk, ...rejectBulk]
				.map((id, index) => invoiceSql(id, north, `ATN B${index + 1}`))
				.join('; ')
		);
		await member.reload();
		await member.getByRole('checkbox', { name: 'Selectează factura ATN B1' }).check();
		await member.getByRole('checkbox', { name: 'Selectează factura ATN B2' }).check();
		await member.getByRole('button', { name: 'Acceptă selecția' }).click();
		await expect(member.getByText('Facturi acceptate: 2.')).toBeVisible();
		await member.getByRole('checkbox', { name: 'Selectează toate facturile afișate' }).check();
		await member.getByRole('button', { name: 'Refuză selecția' }).click();
		await member.getByRole('button', { name: 'Confirmă refuzul' }).click();
		await expect(member.getByText('Facturi refuzate: 2.')).toBeVisible();

		const decisionOptions = {
			form: {},
			headers: { accept: 'text/html', origin: baseURL ?? 'http://localhost:4173' },
			maxRedirects: 0
		};
		const [first, second] = await Promise.all([
			member.request.post(`/invoices/${concurrent}?/accept`, decisionOptions),
			page.request.post(`/invoices/${concurrent}?/reject`, decisionOptions)
		]);
		expect([200, 303]).toContain(first.status());
		expect(second.status()).toBe(first.status());
		await page.goto('/invoices?view=archive');
		if (first.status() === 200) await expect(page.getByText('Factură SUD 099')).toBeVisible();
		else await expect(page.getByText('Factură SUD 099')).toHaveCount(0);
		await expect(page.getByText('Factură ATN 042')).toBeVisible();
		await page.setViewportSize({ height: 900, width: 1440 });
		await page.screenshot({ path: testInfo.outputPath('invoice-archive-desktop.png') });
		runSql(`update invoice set accepted_at = null, expires_at = 0 where id = '${keep}'`);
		expect((await member.request.get(pdfUrl)).status()).toBe(404);
		runSql(invoiceSql(pendingDeletion, north, 'ATN PENDING'));
		expect(
			(
				await member.request.post('/entities?/remove', {
					form: { id: north.id },
					headers: { origin: baseURL ?? 'http://localhost:4173' }
				})
			).status()
		).toBe(403);
		await page.goto('/entities');
		const entity = page.getByRole('listitem').filter({ hasText: north.name });
		await entity.getByText('Șterge entitatea', { exact: true }).click();
		await entity.getByRole('button', { name: 'Șterge definitiv' }).click();
		await expect(entity).toHaveCount(0);
		expect((await member.request.get(`/invoices/${pendingDeletion}`)).status()).toBe(404);
		expect((await member.request.get(`/invoices/${acceptBulk[0]}`)).status()).toBe(404);
	} finally {
		runSql(
			[
				`delete from invoice where id in ('${fixtures.join("','")}')`,
				`delete from invoice_receipt where entity_id in ('${north.id}', '${south.id}')`,
				`delete from anaf_entity where id in ('${north.id}', '${south.id}')`,
				`delete from user where email = '${email}'`
			].join('; ')
		);
		runR2('delete', key, '--force');
		await memberContext.close();
	}
});

function invoiceSql(
	id: string,
	entity: { cif: number; id: string },
	number: string,
	expires = Date.now() + 3_600_000
) {
	return [
		`insert into invoice_receipt (entity_id, invoice_id, message_id) values ('${entity.id}', '${id}', '${id}')`,
		`insert into invoice (archive_key, cif, currency, customer_name, direction, entity_id, environment, expires_at, id, issue_date, item_count, message_id, number, supplier_name, total, user_id) select '${id}.zip', '${entity.cif}', 'RON', 'Asociația pentru Proiecte Urbane', 'received', '${entity.id}', 'test', ${expires}, '${id}', '2026-12-09', 1, '${id}', '${number}', 'Echipamente și Servicii SRL', '123.45', user.id from user where email = 'admin@example.com'`
	].join('; ');
}

function printInvoiceXml() {
	const positions = Array.from(
		{ length: 60 },
		(_, index) => `
		<a:InvoiceLine>
			<b:ID>${index + 1}</b:ID><b:InvoicedQuantity unitCode="H87">2.000</b:InvoicedQuantity>
			<b:LineExtensionAmount currencyID="RON">200.00</b:LineExtensionAmount>
			<a:Item><b:Description>Înlocuire, montaj și întreținere pentru echipamente</b:Description>
				<b:Name>Poziție ${String(index + 1).padStart(3, '0')} – șuruburi și accesorii</b:Name>
				<a:ClassifiedTaxCategory><b:Percent>21</b:Percent></a:ClassifiedTaxCategory>
			</a:Item>
			<a:Price><b:PriceAmount currencyID="RON">100.00</b:PriceAmount></a:Price>
		</a:InvoiceLine>
	`
	).join('');
	return `<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
		xmlns:a="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
		xmlns:b="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
		<b:ID>ȘABLON 042</b:ID><b:IssueDate>2026-12-01</b:IssueDate><b:DueDate>2026-12-20</b:DueDate>
		<b:DocumentCurrencyCode>RON</b:DocumentCurrencyCode>
		<a:AccountingSupplierParty><a:Party>
			<a:PostalAddress><b:StreetName>Strada Făgetului 15</b:StreetName><b:CityName>Târgu Mureș</b:CityName></a:PostalAddress>
			<a:PartyTaxScheme><b:CompanyID>RO001234</b:CompanyID></a:PartyTaxScheme>
			<a:PartyLegalEntity><b:RegistrationName>Știință și Cercetare SRL</b:RegistrationName></a:PartyLegalEntity>
		</a:Party></a:AccountingSupplierParty>
		<a:AccountingCustomerParty><a:Party><a:PartyName>
			<b:Name>Asociația pentru Proiecte Urbane</b:Name>
		</a:PartyName></a:Party></a:AccountingCustomerParty>
		<a:TaxTotal><b:TaxAmount currencyID="RON">2520.00</b:TaxAmount></a:TaxTotal>
		<a:LegalMonetaryTotal>
			<b:TaxExclusiveAmount currencyID="RON">12000.00</b:TaxExclusiveAmount>
			<b:TaxInclusiveAmount currencyID="RON">14520.00</b:TaxInclusiveAmount>
			<b:PayableAmount currencyID="RON">14000.00</b:PayableAmount>
		</a:LegalMonetaryTotal>
		${positions}
	</Invoice>`;
}

function runR2(operation: 'delete' | 'put', key: string, ...args: string[]) {
	execFileSync('bun', [
		'run',
		'cf',
		'r2',
		'objects',
		operation,
		key,
		'--bucket-name',
		'solivra-dev-files',
		'--cf-r2-jurisdiction',
		'eu',
		'--local',
		'--persist-to',
		'.cloudflare/state/e2e',
		...args
	]);
}
