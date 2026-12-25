import { Pool, type PoolConfig } from 'pg';
import { env } from '$env/dynamic/private';

let pool: Pool | null = null;

/**
 * Build TLS configuration for PostgreSQL connections.
 * Enforces certificate verification by default; allows explicit opt-out or custom CA via env vars.
 */
export function buildPostgresSslConfig(
	envMap: Record<string, string | undefined> = env,
): PoolConfig['ssl'] {
	const sslMode = envMap.DATABASE_SSL?.trim().toLowerCase();
	if (sslMode === 'false' || sslMode === 'disable') {
		return false;
	}

	const rejectUnauthorized =
		envMap.DATABASE_SSL_REJECT_UNAUTHORIZED?.trim().toLowerCase() !== 'false';
	const caCert = envMap.DATABASE_CA_CERT?.trim();

	return {
		rejectUnauthorized,
		...(caCert ? { ca: caCert.replace(/\\n/g, '\n') } : {}),
	};
}

function applyDatabasePassword(databaseUrl: string, password: string): string {
	let parsed: URL;
	try {
		parsed = new URL(databaseUrl);
	} catch {
		throw new Error(
			'DATABASE_URL must be a valid PostgreSQL connection URL when DATABASE_PASSWORD is set',
		);
	}

	parsed.searchParams.delete('password');
	if (parsed.hostname) {
		parsed.password = encodeURIComponent(password);
	} else {
		parsed.searchParams.set('password', password);
	}
	return parsed.toString();
}

/**
 * Build PostgreSQL PoolConfig from environment variables.
 * Supports separating the secret password into DATABASE_PASSWORD while keeping
 * connection details (including username) in DATABASE_URL, as well as full DATABASE_URLs.
 */
export function buildPostgresPoolConfig(
	envMap: Record<string, string | undefined> = env,
): PoolConfig {
	const databaseUrl = envMap.DATABASE_URL?.trim();
	if (!databaseUrl) {
		throw new Error('DATABASE_URL environment variable is not set');
	}

	const databasePassword = envMap.DATABASE_PASSWORD;
	const hasSeparatePassword = databasePassword !== undefined && databasePassword !== '';

	if (hasSeparatePassword && databaseUrl.startsWith('/')) {
		return {
			connectionString: databaseUrl,
			password: databasePassword,
			ssl: buildPostgresSslConfig(envMap),
		};
	}

	const connectionString = hasSeparatePassword
		? applyDatabasePassword(databaseUrl, databasePassword)
		: databaseUrl;

	return {
		connectionString,
		ssl: buildPostgresSslConfig(envMap),
	};
}

/**
 * Get or create a database connection pool
 */
export function getPool(): Pool {
	if (!pool) {
		pool = new Pool(buildPostgresPoolConfig(env));

		pool.on('error', (err) => {
			console.error('Unexpected error on idle client', err);
		});
	}

	return pool;
}

/**
 * Close the database connection pool
 */
export async function closePool(): Promise<void> {
	if (pool) {
		await pool.end();
		pool = null;
	}
}
