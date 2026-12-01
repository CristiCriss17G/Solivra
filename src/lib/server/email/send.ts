import { render } from '@svelte-plugin/email/render';

import * as m from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';

import MagicLinkEmail from '../../../emails/magic-link.svelte';

export async function sendMagicLink(binding: Env['EMAIL'], from: string, to: string, url: string) {
	const locale = getLocale();
	const strings = { locale };
	const subject = m.magic_subject({}, strings);
	const [html, text] = await render(MagicLinkEmail, {
		action: m.magic_action({}, strings),
		body: m.magic_body({}, strings),
		locale,
		subject,
		url
	});

	// Avoid propagating provider errors that may contain recipient or message data.
	try {
		await binding.send({ from, html, subject, text, to });
	} catch {
		throw new Error('Email delivery failed');
	}
}
