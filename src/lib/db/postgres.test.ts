import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({
	env: {},
}));

import { buildPostgresSslConfig } from './postgres';

describe('buildPostgresSslConfig', () => {
	it('enforces TLS certificate verification by default', () => {
		expect(buildPostgresSslConfig({})).toEqual({ rejectUnauthorized: true });
	});

	it('supports explicit opt-out via DATABASE_SSL_REJECT_UNAUTHORIZED=false', () => {
		expect(buildPostgresSslConfig({ DATABASE_SSL_REJECT_UNAUTHORIZED: 'false' })).toEqual({
			rejectUnauthorized: false,
		});
	});

	it('supports custom CA certificate with escaped newlines', () => {
		expect(
			buildPostgresSslConfig({
				DATABASE_CA_CERT: '-----BEGIN CERTIFICATE-----\\nABC\\n-----END CERTIFICATE-----',
			}),
		).toEqual({
			rejectUnauthorized: true,
			ca: '-----BEGIN CERTIFICATE-----\nABC\n-----END CERTIFICATE-----',
		});
	});

	it('allows disabling SSL for local development when DATABASE_SSL=disable', () => {
		expect(buildPostgresSslConfig({ DATABASE_SSL: 'disable' })).toBe(false);
	});
});
