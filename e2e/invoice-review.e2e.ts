import { expect, test } from '@playwright/test';
import { randomInt } from 'node:crypto';
import { v7 as uuidv7 } from 'uuid';

import { runSql, signIn } from './fixtures.ts';

test.use({ locale: 'ro-RO' });

test('filters by company and keeps only the first invoice decision', async ({
	baseURL,
	browser,
	page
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
	const fixtures = [keep, reject, concurrent, expired];
	try {
		await signIn(page, 'admin@example.com');
		await signIn(member, email);
		runSql(
			[
				`update user set approved_at = ${Date.now()} where email = '${email}'`,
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
		await member.getByRole('button', { name: 'Acceptă factura' }).click();
		await expect(member.getByText(/Acceptată la/)).toBeVisible();
		await member.getByRole('main').getByRole('link', { exact: true, name: 'Arhivă' }).click();
		await expect(member).toHaveURL(
			(url) =>
				url.searchParams.get('view') === 'archive' && url.searchParams.get('entity') === north.id
		);
		await expect(company).toHaveValue(north.id);
		await expect(member.getByText('Factură ATN 042')).toBeVisible();
		await expect(member.getByText('Factură ATN 043')).toHaveCount(0);

		await member.goto(`/invoices/${reject}?entity=${north.id}`);
		await expect(member.getByRole('button', { name: 'Confirmă refuzul' })).toBeHidden();
		await member.getByText('Refuză factura', { exact: true }).click();
		await member.getByRole('button', { name: 'Confirmă refuzul' }).click();
		await expect(member.getByText(/Factura a fost refuzată/)).toBeVisible();
		await expect(company).toHaveValue(north.id);
		await expect(member.getByText('Factură ATN 043')).toHaveCount(0);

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
	} finally {
		runSql(
			[
				`delete from invoice where id in ('${fixtures.join("','")}')`,
				`delete from invoice_receipt where entity_id in ('${north.id}', '${south.id}')`,
				`delete from anaf_entity where id in ('${north.id}', '${south.id}')`,
				`delete from user where email = '${email}'`
			].join('; ')
		);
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
