import * as m from '#lib/paraglide/messages.js';

// Common UNECE Rec. 20 units and X-prefixed packaging codes from Rec. 21.
const unitNames = new Map<string, () => string>([
	['C62', m.invoice_unit_one],
	['DAY', m.invoice_unit_day],
	['E48', m.invoice_unit_service],
	['GRM', m.invoice_unit_gram],
	['H87', m.invoice_unit_piece],
	['HUR', m.invoice_unit_hour],
	['KGM', m.invoice_unit_kilogram],
	['KTM', m.invoice_unit_kilometre],
	['KWH', m.invoice_unit_kilowatt_hour],
	['LTR', m.invoice_unit_litre],
	['MIN', m.invoice_unit_minute],
	['MLT', m.invoice_unit_millilitre],
	['MON', m.invoice_unit_month],
	['MTK', m.invoice_unit_square_metre],
	['MTQ', m.invoice_unit_cubic_metre],
	['MTR', m.invoice_unit_metre],
	['TNE', m.invoice_unit_tonne],
	['XBX', m.invoice_unit_box],
	['XPK', m.invoice_unit_package],
	['XPX', m.invoice_unit_pallet]
]);

export function invoiceUnitLabel(value: string) {
	const code = value.trim();
	const name = unitNames.get(code.toUpperCase());
	return name ? `${name()} (${code})` : code;
}
