import { lookup as dnsLookup } from 'node:dns/promises';

export class SsrfBlockedError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'SsrfBlockedError';
	}
}

export type DnsLookupFn = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

const BLOCKED_HOSTNAMES = new Set([
	'localhost',
	'localhost.localdomain',
	'metadata.google.internal',
	'metadata.goog',
	'metadata',
]);

const BLOCKED_HOSTNAME_SUFFIXES = ['.localhost', '.local', '.internal'];

function normalizeHostname(hostname: string): string {
	return hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
}

export function isBlockedHostname(hostname: string): boolean {
	const normalized = normalizeHostname(hostname);
	if (!normalized) {
		return true;
	}
	if (BLOCKED_HOSTNAMES.has(normalized)) {
		return true;
	}
	return BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

function parseIpv4(ip: string): number[] | null {
	const parts = ip.split('.');
	if (parts.length !== 4) {
		return null;
	}
	const octets: number[] = [];
	for (const part of parts) {
		if (!/^\d{1,3}$/.test(part)) {
			return null;
		}
		const n = Number(part);
		if (n < 0 || n > 255) {
			return null;
		}
		octets.push(n);
	}
	return octets;
}

export function isPrivateOrReservedIpv4(ip: string): boolean {
	const octets = parseIpv4(ip);
	if (!octets) {
		return true;
	}
	const [a, b, c] = octets;

	// 0.0.0.0/8 (this network)
	if (a === 0) return true;
	// 10.0.0.0/8 (RFC1918 private)
	if (a === 10) return true;
	// 100.64.0.0/10 (CGNAT / shared address space)
	if (a === 100 && b >= 64 && b <= 127) return true;
	// 127.0.0.0/8 (loopback)
	if (a === 127) return true;
	// 169.254.0.0/16 (link-local & cloud metadata 169.254.169.254)
	if (a === 169 && b === 254) return true;
	// 172.16.0.0/12 (RFC1918 private)
	if (a === 172 && b >= 16 && b <= 31) return true;
	// 192.0.0.0/24 (IETF protocol assignments)
	if (a === 192 && b === 0 && c === 0) return true;
	// 192.0.2.0/24 (TEST-NET-1)
	if (a === 192 && b === 0 && c === 2) return true;
	// 192.168.0.0/16 (RFC1918 private)
	if (a === 192 && b === 168) return true;
	// 198.18.0.0/15 (benchmarking)
	if (a === 198 && (b === 18 || b === 19)) return true;
	// 198.51.100.0/24 (TEST-NET-2)
	if (a === 198 && b === 51 && c === 100) return true;
	// 203.0.113.0/24 (TEST-NET-3)
	if (a === 203 && b === 0 && c === 113) return true;
	// 224.0.0.0/4 (multicast) and 240.0.0.0/4 (reserved / broadcast)
	if (a >= 224) return true;

	return false;
}

function expandIpv6(ip: string): number[] | null {
	// Strip zone index if present (e.g. fe80::1%eth0)
	const zoneStripped = ip.split('%')[0].toLowerCase();

	// Handle embedded IPv4 suffix (e.g. ::ffff:127.0.0.1)
	let normalized = zoneStripped;
	const lastColon = normalized.lastIndexOf(':');
	if (lastColon !== -1 && normalized.slice(lastColon + 1).includes('.')) {
		const ipv4Part = normalized.slice(lastColon + 1);
		const octets = parseIpv4(ipv4Part);
		if (!octets) {
			return null;
		}
		const high = ((octets[0] << 8) | octets[1]).toString(16);
		const low = ((octets[2] << 8) | octets[3]).toString(16);
		normalized = `${normalized.slice(0, lastColon)}:${high}:${low}`;
	}

	const doubleColonParts = normalized.split('::');
	if (doubleColonParts.length > 2) {
		return null;
	}

	const left = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
	const right = doubleColonParts.length === 2 && doubleColonParts[1] ? doubleColonParts[1].split(':') : [];

	let groups: string[];
	if (doubleColonParts.length === 2) {
		const missing = 8 - (left.length + right.length);
		if (missing < 1) {
			return null;
		}
		groups = [...left, ...Array<string>(missing).fill('0'), ...right];
	} else {
		if (left.length !== 8) {
			return null;
		}
		groups = left;
	}

	const values: number[] = [];
	for (const group of groups) {
		if (!/^[0-9a-f]{1,4}$/.test(group)) {
			return null;
		}
		values.push(parseInt(group, 16));
	}
	return values;
}

export function isPrivateOrReservedIpv6(ip: string): boolean {
	const groups = expandIpv6(ip);
	if (!groups) {
		return true;
	}

	const isAllZero = groups.every((g) => g === 0);
	// :: (unspecified)
	if (isAllZero) return true;
	// ::1 (loopback)
	if (groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1) return true;

	// ::ffff:0:0/96 (IPv4-mapped IPv6) or ::ffff:0:0:0/96 (IPv4-translated)
	if (
		groups[0] === 0 &&
		groups[1] === 0 &&
		groups[2] === 0 &&
		groups[3] === 0 &&
		groups[4] === 0 &&
		groups[5] === 0xffff
	) {
		const mappedIpv4 = `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
		return isPrivateOrReservedIpv4(mappedIpv4);
	}

	// 64:ff9b::/96 (NAT64)
	if (
		groups[0] === 0x0064 &&
		groups[1] === 0xff9b &&
		groups[2] === 0 &&
		groups[3] === 0 &&
		groups[4] === 0 &&
		groups[5] === 0
	) {
		const mappedIpv4 = `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`;
		return isPrivateOrReservedIpv4(mappedIpv4);
	}

	// fc00::/7 (unique local)
	if ((groups[0] & 0xfe00) === 0xfc00) return true;
	// fe80::/10 (link-local)
	if ((groups[0] & 0xffc0) === 0xfe80) return true;
	// fec0::/10 (deprecated site-local)
	if ((groups[0] & 0xffc0) === 0xfec0) return true;
	// ff00::/8 (multicast)
	if ((groups[0] & 0xff00) === 0xff00) return true;
	// 2001:db8::/32 (documentation)
	if (groups[0] === 0x2001 && groups[1] === 0x0db8) return true;

	return false;
}

export function detectIpVersion(ip: string): 0 | 4 | 6 {
	const cleaned = normalizeHostname(ip).split('%')[0];
	if (parseIpv4(cleaned) !== null) {
		return 4;
	}
	if (cleaned.includes(':') && expandIpv6(cleaned) !== null) {
		return 6;
	}
	return 0;
}

export function isPrivateOrReservedIp(ip: string): boolean {
	const cleaned = normalizeHostname(ip).split('%')[0];
	const version = detectIpVersion(cleaned);
	if (version === 4) {
		return isPrivateOrReservedIpv4(cleaned);
	}
	if (version === 6) {
		return isPrivateOrReservedIpv6(cleaned);
	}
	return true;
}

function allowPrivateTargetsInNonProd(): boolean {
	if (process.env.VERCEL_ENV === 'production') {
		return false;
	}
	return process.env.ALLOW_PRIVATE_PROXY_TARGETS === 'true' || process.env.E2E_TEST === 'true';
}

const defaultLookup: DnsLookupFn = async (hostname) => {
	return dnsLookup(hostname, { all: true, verbatim: true });
};

/**
 * Validate that a target URL points to a public http(s) host and not a private,
 * loopback, link-local, or cloud metadata address.
 */
export async function assertSafeExternalUrl(
	target: URL | string,
	options?: { lookup?: DnsLookupFn },
): Promise<URL> {
	let parsed: URL;
	try {
		parsed = target instanceof URL ? target : new URL(target);
	} catch {
		throw new SsrfBlockedError('Invalid target URL');
	}

	if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
		throw new SsrfBlockedError('Only http and https protocols are allowed');
	}

	if (allowPrivateTargetsInNonProd()) {
		return parsed;
	}

	const hostname = normalizeHostname(parsed.hostname);
	if (isBlockedHostname(hostname)) {
		throw new SsrfBlockedError('Access to internal or reserved hosts is not allowed');
	}

	const ipVersion = detectIpVersion(hostname);
	if (ipVersion !== 0) {
		if (isPrivateOrReservedIp(hostname)) {
			throw new SsrfBlockedError('Access to private or reserved IP addresses is not allowed');
		}
		return parsed;
	}

	const lookupFn = options?.lookup ?? defaultLookup;
	let records: Array<{ address: string; family: number }>;
	try {
		records = await lookupFn(hostname);
	} catch {
		throw new SsrfBlockedError('Failed to resolve target host');
	}

	if (!records || records.length === 0) {
		throw new SsrfBlockedError('Target host did not resolve to any IP address');
	}

	for (const record of records) {
		if (isPrivateOrReservedIp(record.address)) {
			throw new SsrfBlockedError('Target host resolves to a private or reserved IP address');
		}
	}

	return parsed;
}
