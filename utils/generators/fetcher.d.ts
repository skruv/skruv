export type select = {
    table: string;
    select: select[];
};
export type andOr = {
    field: string;
    condition: string;
    value: string;
};
export type order = {
    field: string;
    direction: string;
};
export type pgReq = {
    table: string;
    select?: select[];
    and?: andOr[];
    or?: andOr[];
    order?: order[];
    limit?: string;
    offset?: string;
    where?: {
        [key: string]: string;
    };
};
export declare class HTTPError extends Error {
    ok: boolean;
    request: FetchRequest;
    status: number;
    headers: Headers;
    body: JSONValue;
    /**
     * @param {FetchRequest} request
     * @param {number} status
     * @param {Headers} headers
     * @param {JSONValue} body
     */
    constructor(request: FetchRequest, status: number, headers: Headers, body: JSONValue);
}
export declare class HTTPEmptyError extends HTTPError {
    /**
     * @param {FetchRequest} request
     * @param {number} status
     * @param {Headers} headers
     * @param {JSONValue} body
     */
    constructor(request: FetchRequest, status: number, headers: Headers, body: JSONValue);
}
export type SkruvRequestInitAdditional = {
    allowEmpty?: boolean;
};
export type SkruvRequestInit = RequestInit & SkruvRequestInitAdditional;
export type JSONValue = null | string | number | boolean | JSONValue[] | {
    [x: string]: JSONValue;
};
export type FetchRequest = {
    req: string | pgReq;
    url: string;
    opt: SkruvRequestInit;
};
export type SkruvResponse = {
    ok: boolean;
    request: FetchRequest;
    headers: Headers;
    body: JSONValue;
};
export type FetchResult = HTTPEmptyError | HTTPError | SkruvResponse | Error;
/**
 * @param {string} _key
 * @param {unknown} value
 * @returns {unknown}
 */
export declare const replacer: (_key: string, value: unknown) => unknown;
export type SerializedHTTPError = {
    request: FetchRequest;
    status: number;
    headers: Headers;
    body: JSONValue;
};
/** Request key -> its result. @type {Map<string, FetchResult>} */
export declare const cache: Map<string, FetchResult>;
/** Request key -> ids of the objects in its result. @type {Map<string, unknown[]>} */
export declare const idMap: Map<string, unknown[]>;
/**
 * @param {string | pgReq | AsyncIterable<string | pgReq>} _req
 * @param {SkruvRequestInit} opt
 * @returns {AsyncGenerator<FetchResult>}
 */
export declare const fetchGenerator: (_req: string | pgReq | AsyncIterable<string | pgReq>, opt?: SkruvRequestInit) => AsyncGenerator<FetchResult>;
/**
 * Fetching a single value
 *
 * @param {string | pgReq | AsyncIterable<string | pgReq>} req
 * @param {SkruvRequestInit} opt
 * @returns {Promise<FetchResult | undefined>}
 */
export declare const fetchSingle: (req: string | pgReq | AsyncIterable<string | pgReq>, opt: SkruvRequestInit) => Promise<FetchResult | undefined>;
