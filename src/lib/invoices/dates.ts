import { getLocale } from '#lib/paraglide/runtime.js';

export function formatInvoiceDate(timestamp: number) {
	return new Intl.DateTimeFormat(getLocale(), {
		dateStyle: 'medium',
		timeStyle: 'short',
		timeZone: 'Europe/Bucharest'
	}).format(timestamp);
}
