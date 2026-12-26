# Sample Server Configurations

These JSON templates can be uploaded directly via **Saved Configs -> Upload Config** on the start page.

## Included Templates

### 1. `vercel-rest-api.json`
- **OpenAPI URL**: `https://openapi.vercel.sh/`
- **Base Path**: `https://api.vercel.com`
- **CORS Proxy**: Enabled (`true`)
- **Setup after upload**:
  - Configure your Vercel Personal Access Token in **Settings -> Security -> Bearer Token**.
  - Optionally set `teamId=<TEAM_ID>` in **Settings -> Request -> Additional Query Parameters** when targeting a team.

### 2. `supabase-management-api.json`
- **OpenAPI URL**: `https://api.supabase.com/api/v1-json`
- **Base Path**: `https://api.supabase.com`
- **CORS Proxy**: Enabled (`true`)
- **OAuth 2.0 PKCE URLs**: Pre-filled for Supabase Management OAuth (`authorize` and `token` endpoints).
- **Setup after upload**:
  - Either set your Supabase Personal Access Token (`sbp_...`) in **Settings -> Security -> Bearer Token**, or enter your OAuth App Client ID and click **Connect**.

### 3. `supabase-postgrest.json`
- **OpenAPI URL**: `https://<PROJECT_REF>.supabase.co/rest/v1/`
- **Base Path**: `https://<PROJECT_REF>.supabase.co/rest/v1`
- **Default Header**: `Prefer: return=representation`
- **Setup before upload**:
  - Replace `<PROJECT_REF>` with your Supabase project ref (or replace the full URL if self-hosting).
  - Replace `<SUPABASE_ANON_KEY>` (under `security.secrets`) and `<SUPABASE_ANON_KEY_OR_JWT>` (under `security.bearer`) with your project API key (and optional user JWT for RLS). The `apikey` request header references `${secrets.apikey}`.
  - Because PostgREST requires `apikey` / `Authorization` headers to fetch the OpenAPI schema itself, these fields are marked `"persist": true`. When uploaded, they are encrypted in your browser (AES-256-GCM) with your local encryption passphrase before being sent to the server.
  - To target a non-`public` schema, add `Accept-Profile` and `Content-Profile` headers to `requestSettings.headers`.
