export enum RESEPONSE_BODY_TYPE {
    JSON = "JSON",
    TEXT = "TEXT"
}
export interface RestApiResponse {
    ok: boolean;
    error?: any;
    status?: number;
    url: string;
    headers?: Record<string, string>;
    responseBody?: any;
    responseBodyType?: RESEPONSE_BODY_TYPE
}

export async function parseToApiResponse(response:Response) :Promise<RestApiResponse>{
    
    let responseBody
    let responseBodyType
    const headers: Record<string, string> = {}
    for (const pair of response.headers.entries()) {
        headers[pair[0].toLocaleLowerCase()] = pair[1]
    }
    const text = await response.text()
    if (headers["content-type"] && headers["content-type"].includes("json")) {
        if (text.trim().length === 0) {
            responseBody = null
            responseBodyType = RESEPONSE_BODY_TYPE.JSON
        } else {
            try {
                responseBody = JSON.parse(text)
                responseBodyType = RESEPONSE_BODY_TYPE.JSON
            } catch {
                responseBody = text
                responseBodyType = RESEPONSE_BODY_TYPE.TEXT
            }
        }
    } else {
        responseBody = text
        responseBodyType = RESEPONSE_BODY_TYPE.TEXT
    }
    return {
        ok: response.ok,
        status: response.status,
        url: response.url,
        headers: headers,
        responseBody,
        responseBodyType
    }
}
// export async function parseToApiRequest(response:Response) :Promise<RestApiResponse>{
    
// }