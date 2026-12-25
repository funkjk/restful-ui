export interface AuthUser {
	id: string;
	email: string | null;
	givenName: string | null;
	familyName: string | null;
	picture: string | null;
}

export interface AuthMeResponse {
	authenticated: boolean;
	authEnabled: boolean;
	user: AuthUser | null;
}
