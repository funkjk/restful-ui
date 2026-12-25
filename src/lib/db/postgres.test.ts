import { describe, expect, it, vi } from 'vitest';
import { Client } from 'pg';

vi.mock('$env/dynamic/private', () => ({
	env: {},
}));

import { buildPostgresPoolConfig, buildPostgresSslConfig } from './postgres';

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

describe('buildPostgresPoolConfig', () => {
	it('throws when DATABASE_URL is not set', () => {
		expect(() => buildPostgresPoolConfig({})).toThrow(
			'DATABASE_URL environment variable is not set',
		);
	});

	it('keeps full DATABASE_URL with embedded password when DATABASE_PASSWORD is unset', () => {
		const config = buildPostgresPoolConfig({
			DATABASE_URL: 'postgresql://appuser:embedded@db.example.com:5432/restful_ui',
		});
		const client = new Client(config);
		expect(client.host).toBe('db.example.com');
		expect(client.port).toBe(5432);
		expect(client.database).toBe('restful_ui');
		expect(client.user).toBe('appuser');
		expect(client.password).toBe('embedded');
	});

	it('combines DATABASE_URL (with username) and separate DATABASE_PASSWORD', () => {
		const config = buildPostgresPoolConfig({
			DATABASE_URL:
				'postgresql://appuser@db.example.com:5432/restful_ui?application_name=restful-ui',
			DATABASE_PASSWORD: 'separate-secret',
		});
		const client = new Client(config);
		expect(client.host).toBe('db.example.com');
		expect(client.port).toBe(5432);
		expect(client.database).toBe('restful_ui');
		expect(client.user).toBe('appuser');
		expect(client.password).toBe('separate-secret');
	});

	it('preserves special characters in DATABASE_PASSWORD', () => {
		const rawPassword = 'p@ss:w/rd?&#%20+! =secret';
		const config = buildPostgresPoolConfig({
			DATABASE_URL: 'postgresql://appuser@db.example.com:5432/restful_ui',
			DATABASE_PASSWORD: rawPassword,
		});
		const client = new Client(config);
		expect(client.user).toBe('appuser');
		expect(client.password).toBe(rawPassword);
	});

	it('overrides password in DATABASE_URL or query string when DATABASE_PASSWORD is set', () => {
		const config = buildPostgresPoolConfig({
			DATABASE_URL: 'postgresql://appuser:oldpass@db.example.com:5432/restful_ui?password=querypass',
			DATABASE_PASSWORD: 'new-secret',
		});
		const client = new Client(config);
		expect(client.password).toBe('new-secret');
	});

	it('does not leak secret password when DATABASE_URL is invalid', () => {
		const secret = 'super-secret-value';
		let caught: unknown;
		try {
			buildPostgresPoolConfig({
				DATABASE_URL: 'not a valid url',
				DATABASE_PASSWORD: secret,
			});
		} catch (err) {
			caught = err;
		}
		expect(caught).toBeInstanceOf(Error);
		expect((caught as Error).message).not.toContain(secret);
	});

	it('applies DATABASE_SSL settings to the built pool config', () => {
		const config = buildPostgresPoolConfig({
			DATABASE_URL: 'postgresql://appuser@localhost:5432/restful_ui',
			DATABASE_PASSWORD: 'local-secret',
			DATABASE_SSL: 'disable',
		});
		expect(config.ssl).toBe(false);
	});
});
