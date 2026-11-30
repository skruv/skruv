#!/usr/bin/env node
export type Check = {
    page: string;
    ready: string;
    act?: string;
    after?: string;
    results?: string;
};
export type Result = {
    name: string;
    error?: string;
    known?: boolean;
};
