import { expect, test } from 'vitest';

import { isAdmin, isApproved } from './access.js';

test('requires approval independently of the account role', () => {
	const approvedAt = new Date();
	expect(isApproved()).toBe(false);
	expect(isAdmin({ approvedAt: null, banned: false, role: 'admin' })).toBe(false);
	expect(isApproved({ approvedAt, banned: false })).toBe(true);
	expect(isAdmin({ approvedAt, banned: false, role: 'user' })).toBe(false);
	expect(isAdmin({ approvedAt, banned: false, role: 'admin' })).toBe(true);
});

test('blocks a banned account even when it has approval', () => {
	const approvedAt = new Date();
	expect(isApproved({ approvedAt, banned: true })).toBe(false);
	expect(isAdmin({ approvedAt, banned: true, role: 'admin' })).toBe(false);
});
