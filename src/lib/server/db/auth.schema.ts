import { defineRelations } from 'drizzle-orm';

import * as schema from './schema.js';

export const authRelations = defineRelations(schema, (r) => ({
	account: { user: r.one.user({ from: r.account.userId, to: r.user.id }) },
	passkey: { user: r.one.user({ from: r.passkey.userId, to: r.user.id }) },
	session: { user: r.one.user({ from: r.session.userId, to: r.user.id }) },
	user: {
		accounts: r.many.account({ from: r.user.id, to: r.account.userId }),
		passkeys: r.many.passkey({ from: r.user.id, to: r.passkey.userId }),
		sessions: r.many.session({ from: r.user.id, to: r.session.userId })
	}
}));
