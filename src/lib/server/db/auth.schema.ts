import { defineRelations } from 'drizzle-orm';

import * as schema from './schema.js';

export const authRelations = defineRelations(schema, (r) => ({
	account: {
		user: r.one.user({
			from: r.account.userId,
			to: r.user.id
		})
	},
	oauthAccessToken: {
		oauthClient: r.one.oauthClient({
			from: r.oauthAccessToken.clientId,
			to: r.oauthClient.clientId
		}),
		oauthRefreshToken: r.one.oauthRefreshToken({
			from: r.oauthAccessToken.refreshId,
			to: r.oauthRefreshToken.id
		}),
		session: r.one.session({
			from: r.oauthAccessToken.sessionId,
			to: r.session.id
		}),
		user: r.one.user({
			from: r.oauthAccessToken.userId,
			to: r.user.id
		})
	},
	oauthClient: {
		oauthAccessTokens: r.many.oauthAccessToken({
			from: r.oauthClient.clientId,
			to: r.oauthAccessToken.clientId
		}),
		oauthClientResources: r.many.oauthClientResource({
			from: r.oauthClient.clientId,
			to: r.oauthClientResource.clientId
		}),
		oauthConsents: r.many.oauthConsent({
			from: r.oauthClient.clientId,
			to: r.oauthConsent.clientId
		}),
		oauthRefreshTokens: r.many.oauthRefreshToken({
			from: r.oauthClient.clientId,
			to: r.oauthRefreshToken.clientId
		}),
		user: r.one.user({
			from: r.oauthClient.userId,
			to: r.user.id
		})
	},
	oauthClientResource: {
		oauthClient: r.one.oauthClient({
			from: r.oauthClientResource.clientId,
			to: r.oauthClient.clientId
		}),
		oauthResource: r.one.oauthResource({
			from: r.oauthClientResource.resourceId,
			to: r.oauthResource.identifier
		})
	},
	oauthConsent: {
		oauthClient: r.one.oauthClient({
			from: r.oauthConsent.clientId,
			to: r.oauthClient.clientId
		}),
		user: r.one.user({
			from: r.oauthConsent.userId,
			to: r.user.id
		})
	},
	oauthRefreshToken: {
		oauthAccessTokens: r.many.oauthAccessToken({
			from: r.oauthRefreshToken.id,
			to: r.oauthAccessToken.refreshId
		}),
		oauthClient: r.one.oauthClient({
			from: r.oauthRefreshToken.clientId,
			to: r.oauthClient.clientId
		}),
		session: r.one.session({
			from: r.oauthRefreshToken.sessionId,
			to: r.session.id
		}),
		user: r.one.user({
			from: r.oauthRefreshToken.userId,
			to: r.user.id
		})
	},
	oauthResource: {
		oauthClientResources: r.many.oauthClientResource({
			from: r.oauthResource.identifier,
			to: r.oauthClientResource.resourceId
		})
	},
	passkey: {
		user: r.one.user({
			from: r.passkey.userId,
			to: r.user.id
		})
	},
	session: {
		oauthAccessTokens: r.many.oauthAccessToken({
			from: r.session.id,
			to: r.oauthAccessToken.sessionId
		}),
		oauthRefreshTokens: r.many.oauthRefreshToken({
			from: r.session.id,
			to: r.oauthRefreshToken.sessionId
		}),
		user: r.one.user({
			from: r.session.userId,
			to: r.user.id
		})
	},
	user: {
		accounts: r.many.account({
			from: r.user.id,
			to: r.account.userId
		}),
		oauthAccessTokens: r.many.oauthAccessToken({
			from: r.user.id,
			to: r.oauthAccessToken.userId
		}),
		oauthClients: r.many.oauthClient({
			from: r.user.id,
			to: r.oauthClient.userId
		}),
		oauthConsents: r.many.oauthConsent({
			from: r.user.id,
			to: r.oauthConsent.userId
		}),
		oauthRefreshTokens: r.many.oauthRefreshToken({
			from: r.user.id,
			to: r.oauthRefreshToken.userId
		}),
		passkeys: r.many.passkey({
			from: r.user.id,
			to: r.passkey.userId
		}),
		sessions: r.many.session({
			from: r.user.id,
			to: r.session.userId
		})
	}
}));
