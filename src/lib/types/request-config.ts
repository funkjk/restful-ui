export interface RequestHeader {
  name: string;
  value: string;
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

function isPersisted(entry: { persist?: boolean } | undefined): boolean {
  return entry !== undefined && entry.persist !== false;
}

function pickPersisted<T extends object>(record: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(record).filter(([, entry]) => isPersisted(entry)),
  ) as Partial<T>;
}

/** Strip entries marked persist:false for server/ConfigStore payloads. */
export function toPersistedRequestSettings(settings: RequestSettings): RequestSettings {
  const entries = settings.variables?.entries;
  const security = settings.security;
  if (!entries?.length && !security) {
    return settings;
  }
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
    variables: persistedEntries.length > 0 ? { entries: persistedEntries } : undefined,
    security: Object.keys(nextSecurity).length > 0 ? nextSecurity : undefined,
  };
}
