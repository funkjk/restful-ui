const PLACEHOLDER =
	/\$\{([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_-]*)?)\}/g;
const SECRET_PLACEHOLDER = /\$\{secrets\.([A-Za-z_][A-Za-z0-9_-]*)\}/g;

/**
 * Replace ${name} and ${secrets.name} placeholders using a variable table.
 * Undefined names throw (fail closed).
 */
export function interpolate(
	template: string,
	variables: Record<string, string>,
): string {
	return template.replace(PLACEHOLDER, (_match, name: string) => {
		if (!(name in variables)) {
			throw new Error(`Unknown variable in template: \${${name}}`);
		}
		return variables[name];
	});
}

/**
 * Replace known ${secrets.name} placeholders without failing on other placeholders
 * (useful when fetching OpenAPI specs before dynamic per-request variables run).
 */
export function interpolateKnownSecrets(
	template: string,
	secrets: Record<string, string>,
): string {
	return template.replace(SECRET_PLACEHOLDER, (match, name: string) => {
		if (name in secrets) {
			return secrets[name];
		}
		return match;
	});
}

export function interpolateHeaders(
	headers: Record<string, string>,
	variables: Record<string, string>,
): Record<string, string> {
	const out: Record<string, string> = {};
	for (const [key, value] of Object.entries(headers)) {
		out[key] = interpolate(value, variables);
	}
	return out;
}
