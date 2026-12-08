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

/**
 * Get or create a database connection pool
 */
export function getPool(): Pool {
	if (!pool) {
		const databaseUrl = env.DATABASE_URL;
		if (!databaseUrl) {
			throw new Error('DATABASE_URL environment variable is not set');
		}

		pool = new Pool({
			connectionString: databaseUrl,
			ssl: buildPostgresSslConfig(env),
		});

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
