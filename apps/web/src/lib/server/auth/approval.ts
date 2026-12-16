type AccessUser = Pick<NonNullable<App.Locals['user']>, 'approvedAt' | 'banned' | 'role'>;

export function isAdmin(account?: AccessUser) {
	return account?.role === 'admin' && isApproved(account);
}

export function isApproved(account?: Pick<AccessUser, 'approvedAt' | 'banned'>) {
	return Boolean(account?.approvedAt && !account.banned);
}
