export interface RequestHeader {
  name: string;
  value: string;
  persist?: boolean;
}

export interface VariableEntry {
  name: string;
  expression: string;
  persist?: boolean;
}

export interface RequestVariables {
  entries: VariableEntry[];
}

export interface PersistableValue<T> {
  value: T;
  persist?: boolean;
}

export interface BearerAuthSettings {
  token?: PersistableValue<string>;
}

export type ApiKeyAuthLocation = "header" | "query";

export interface ApiKeyAuthSettings {
  name: string;
  in: ApiKeyAuthLocation;
  value: string;
  persist?: boolean;
}

export interface OAuth2PkceSettings {
  clientId?: PersistableValue<string>;
  authorizationUrl?: PersistableValue<string>;
  tokenUrl?: PersistableValue<string>;
  scopes?: PersistableValue<string[]>;
  offlineAccess?: PersistableValue<boolean>;
  refreshToken?: PersistableValue<string>;
}

export interface SecuritySettings {
  bearer?: BearerAuthSettings;
  apiKeys?: ApiKeyAuthSettings[];
  oauth2Pkce?: OAuth2PkceSettings;
}

export interface RequestSettings {
  headers: RequestHeader[];
  additionalQueryParameter?: string;
  basePath?: string;
  useProxy: boolean;
  proxyBaseUrl?: string;
  variables?: RequestVariables;
  security?: SecuritySettings;
}

const SENSITIVE_HEADER_EXACT = new Set([
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "api-key",
  "apikey",
  "x-auth-token",
  "x-access-token",
  "x-secret-key",
  "x-csrf-token",
  "x-xsrf-token",
]);

const SENSITIVE_HEADER_SUFFIXES = [
  "-token",
  "-secret",
  "-api-key",
  "-apikey",
  "-password",
  "-auth",
];

/** Returns true if a header name typically carries credentials or secrets. */
export function isSensitiveHeaderName(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  if (!normalized) {
    return false;
  }
  if (SENSITIVE_HEADER_EXACT.has(normalized)) {
    return true;
  }
  return SENSITIVE_HEADER_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
}

function isPersisted(entry: { persist?: boolean } | undefined): boolean {
  return entry !== undefined && entry.persist !== false;
}

function isHeaderPersisted(header: RequestHeader): boolean {
  if (header.persist === false) {
    return false;
  }
  if (header.persist === true) {
    return true;
  }
  return !isSensitiveHeaderName(header.name);
}

function pickPersisted<T extends object>(record: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(record).filter(([, entry]) => isPersisted(entry)),
  ) as Partial<T>;
}

/** Strip non-persisted entries and default-sensitive headers for server/ConfigStore payloads. */
export function toPersistedRequestSettings(settings: RequestSettings): RequestSettings {
  const persistedHeaders = (settings.headers ?? []).filter(isHeaderPersisted);
  const entries = settings.variables?.entries;
  const security = settings.security;
  const persistedEntries = entries?.filter(isPersisted) ?? [];

  const nextSecurity: SecuritySettings = {};
  if (security?.bearer?.token && isPersisted(security.bearer.token) && security.bearer.token.value.trim()) {
    nextSecurity.bearer = { token: security.bearer.token };
  }
  if (security?.apiKeys?.length) {
    const persistedApiKeys = security.apiKeys.filter(
      (entry) => isPersisted(entry) && entry.name.trim().length > 0 && entry.value.trim().length > 0,
    );
    if (persistedApiKeys.length > 0) {
      nextSecurity.apiKeys = persistedApiKeys;
    }
  }
  if (security?.oauth2Pkce) {
    const persistedOAuth2Pkce = pickPersisted(security.oauth2Pkce);
    if (Object.keys(persistedOAuth2Pkce).length > 0) {
      nextSecurity.oauth2Pkce = persistedOAuth2Pkce;
    }
  }

  return {
    ...settings,
    headers: persistedHeaders,
    variables: persistedEntries.length > 0 ? { entries: persistedEntries } : undefined,
    security: Object.keys(nextSecurity).length > 0 ? nextSecurity : undefined,
  };
}
