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
    request: {
        req: string;
        url: string;
        opt: SkruvRequestInit;
    };
    status: number;
    headers: Headers;
    body: JSONValue;
    /**
     * @param {{ req: string, url: string, opt: SkruvRequestInit }} request
     * @param {number} status
     * @param {Headers} headers
     * @param {JSONValue} body
     */
    constructor(request: {
        req: string;
        url: string;
        opt: SkruvRequestInit;
    }, status: number, headers: Headers, body: JSONValue);
}
export declare class HTTPEmptyError extends HTTPError {
    /**
     * @param {{ req: string, url: string, opt: SkruvRequestInit }} request
     * @param {number} status
     * @param {Headers} headers
     * @param {JSONValue} body
     */
    constructor(request: {
        req: string;
        url: string;
        opt: SkruvRequestInit;
    }, status: number, headers: Headers, body: JSONValue);
}
export type SkruvRequestInitAdditional = {
    allowEmpty?: boolean;
};
export type SkruvRequestInit = RequestInit & SkruvRequestInitAdditional;
export type JSONValue = string | number | boolean | {
    [x: string]: any;
} | Array<any>;
export type SkruvResponse = {
    ok: boolean;
    request: {
        req: string;
        url: string;
        opt: SkruvRequestInit;
    };
    headers: Headers;
    body: JSONValue;
};
/**
 * @param {any} _key
 * @param {any} value
 * @returns {any}
 */
export declare const replacer: (_key: any, value: any) => any;
export declare const cache: Map<any, any>;
export declare const idMap: Map<any, any>;
/**
 * @param {string | Request | AsyncGenerator<string> | AsyncGenerator<pgReq>} _req
 * @param {SkruvRequestInit} opt
 * @returns {AsyncGenerator<HTTPEmptyError | HTTPError | SkruvResponse>}
 */
export declare const fetchGenerator: (_req: string | Request | AsyncGenerator<string> | AsyncGenerator<pgReq>, opt?: SkruvRequestInit) => AsyncGenerator<HTTPEmptyError | HTTPError | SkruvResponse>;
/**
 * Fetching a single value
 *
 * @param {string | Request | AsyncGenerator<string> | AsyncGenerator<pgReq>} req
 * @param {SkruvRequestInit} opt
 * @returns {Promise<HTTPEmptyError | HTTPError | SkruvResponse>}
 */
export declare const fetchSingle: (req: string | Request | AsyncGenerator<string> | AsyncGenerator<pgReq>, opt: SkruvRequestInit) => Promise<HTTPEmptyError | HTTPError | SkruvResponse>;
