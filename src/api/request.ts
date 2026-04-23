import https from "https";

import { getPreferenceValues } from "@raycast/api";
import fetch, { RequestInit } from "node-fetch";

import { getJiraCredentials } from "../api/jiraCredentials";

type Method = "GET" | "POST" | "PUT" | "DELETE";

type RequestOptions = Partial<{
  method: Method;
  body: RequestInit["body"];
  params: Record<string, string>;
  headers: Record<string, string>;
  useAgileApi: boolean;
}>;

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export const getBaseUrl = () => normalizeBaseUrl(getPreferenceValues<{ siteUrl: string }>().siteUrl);

const agent = (() => {
  const { insecureSSL } = getPreferenceValues<{ insecureSSL: boolean }>();
  return insecureSSL ? new https.Agent({ rejectUnauthorized: false }) : undefined;
})();

export async function request<T>(path: string, options: RequestOptions = { method: "GET" }) {
  const response = await rawRequest(path, options);
  return response?.json() as T;
}

export async function rawRequest(path: string, options: RequestOptions = { method: "GET" }) {
  const { authorizationHeader } = getJiraCredentials();

  const { params, headers, useAgileApi, ...rest } = options;
  const queryParams = params ? `?${new URLSearchParams(params).toString()}` : "";

  const additionalHeaders = headers || { "Content-Type": "application/json" };

  const response = await fetch(
    `${getBaseUrl()}/${useAgileApi ? "rest/agile/1.0" : "rest/api/2"}${path}${queryParams}`,
    {
      headers: {
        Authorization: authorizationHeader,
        Accept: "application/json",
        ...additionalHeaders,
      },
      agent: agent,
      ...rest,
    },
  );

  if (response.ok) {
    if (response.status === 204) {
      return null;
    }

    return response;
  } else {
    const result = await response.json();
    throw new Error(JSON.stringify(result));
  }
}

const uriCache = new Map<string, string>();

export const getAuthenticatedUri = async (uri: string, contentType: string) => {
  if (uriCache.has(uri)) {
    return uriCache.get(uri)!;
  }

  const { authorizationHeader } = getJiraCredentials();
  const response = await fetch(uri, {
    headers: {
      Authorization: authorizationHeader,
    },
    agent: agent,
  });

  if (response.ok) {
    const dataUri = `data:${contentType};base64,${Buffer.from(await response.arrayBuffer()).toString("base64")}`;
    uriCache.set(uri, dataUri);
    return dataUri;
  } else {
    const result = await response.json();
    throw new Error(JSON.stringify(result));
  }
};

export async function autocomplete<T>(url: string, queryParams: Record<string, string>) {
  const { authorizationHeader } = getJiraCredentials();

  // The url passed in parameters can already come with default query parameters
  const { origin, pathname, search } = new URL(url);
  const searchParams = new URLSearchParams(search);
  Object.entries(queryParams).forEach(([key, value]) => searchParams.set(key, value));

  const updatedUrl = `${origin}${pathname}?${searchParams.toString()}`;

  const response = await fetch(updatedUrl, {
    headers: {
      Authorization: authorizationHeader,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    agent: agent,
  });

  if (response.ok) {
    return response.json() as T;
  } else {
    const result = await response.json();
    throw new Error(JSON.stringify(result));
  }
}
