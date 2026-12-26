## Refactroing

 - rename inner method to _xx
 - apiFetch class shoule be has methods(eg. json()) like Response class(isn't it?)
 - SearchParameter
 - Table selectedColumns
 - url-base

# Bug

 - Sveltkit routing slash end bug?

## Improvement

 - RestApi.svelte customizable interface
 - enable swagger-editor
 - add "copy as curl" button to logconsole
 - support form body format
 - can use other option to send to plugin
 - disable caching request
 - enable paging with pagable API
 - select key to link under api
 - tag filter
 - deprecated api
 - oauth
 - enable linking url data in datatable
 - Variables settings with CEL expressions and ${name} interpolation (headers and query); per-entry Persist flag
 - Bearer Token / API Key security settings and OpenAPI compatibility improvements
 - Upload Config creation flow in Saved Configs
 - Client-side E2EE encryption for persisted ServerConfig secrets with localStorage master key
 - Client-side encryption key rotation (decrypt & re-encrypt saved configs when changing an existing key)
 - Replace Security API Keys with Custom Secrets (encrypted, referenced via secrets.<name> in Variables CEL and ${secrets.<name>} in templates)



## Improvement(Extension)

 - return binary
 - cretae extension client library



## Done

 - Separate PostgreSQL password secret (`DATABASE_PASSWORD`) from `DATABASE_URL`
 - Reorder favorites via drag-and-drop (sidebar and dashboard cards)
 - Migrate app authentication from Clerk to Kinde
 - set http headers plugin
 - Create loogging console Component
 - pickup RequestBody histories with other path parameter
 - add "save" button to logconsole
 - add copy button to generaljsoncard
 - selectable headers for datatable
 - customizable datatable column
 - SvelteSupport.ts has default store(isn't it?)
 - add sevral data table column type like timestamp, middle message
 - create setting page to edit local strorage
 - use servers url and replace variables
 - support openapiv2 and v3
 - proxy for get oas file
 - remove anypoint feature
 - proxy for execute api
 - refactoring anypoint.ts file
 - refactoring utils.ts
 - add move left right button to Object datatable
 - hold datetime with caching reqesut
 - get request cache only hold default parameter
 - oas file upload
 - oas file editor


## Extension


 - check sender origin
 - create setting page