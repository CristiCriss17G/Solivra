import { z } from 'zod';

const config = z.object({
	PUBLIC_VAPID_KEY: z.base64url().length(87),
	VAPID_PRIVATE_KEY: z.base64url().length(43),
	VAPID_SUBJECT: z.string().max(512).refine(validSubject)
});

export type PushConfig = NonNullable<ReturnType<typeof readPushConfig>>;

export function readPushConfig(bindings: unknown) {
	const { data } = config.safeParse(bindings);
	if (!data) return;
	return {
		privateKey: data.VAPID_PRIVATE_KEY,
		publicKey: data.PUBLIC_VAPID_KEY,
		subject: data.VAPID_SUBJECT
	};
}

function validSubject(subject: string) {
	if (subject.startsWith('mailto:')) return z.email().safeParse(subject.slice(7)).success;
	const url = URL.parse(subject);
	return (
		url?.protocol === 'https:' && url.hostname !== 'localhost' && !url.username && !url.password
	);
}
