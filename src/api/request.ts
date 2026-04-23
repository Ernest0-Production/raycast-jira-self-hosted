import { getPreferenceValues } from "@raycast/api";

import { jiraFetch, type RequestInit } from "./httpClient";
import { getJiraCredentials } from "./jiraCredentials";

type Method = "GET" | "POST" | "PUT" | "DELETE";

type RequestOptions = Partial<{
  method: Method;
  body: RequestInit["body"];
  params: Record<string, string>;
  headers: Record<string, string>;
  useAgileApi: boolean;
  /** Defaults to `"2"`. Use `"3"` only where needed (e.g. create issue metadata on Jira Cloud). */
  apiVersion: "2" | "3";
}>;

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export const getBaseUrl = () => normalizeBaseUrl(getPreferenceValues<{ siteUrl: string }>().siteUrl);

export async function request<T>(path: string, options: RequestOptions = { method: "GET" }) {
  const response = await rawRequest(path, options);
  return response?.json() as T;
}

export async function rawRequest(path: string, options: RequestOptions = { method: "GET" }) {
  const { authorizationHeader } = getJiraCredentials();

  const { params, headers, useAgileApi, apiVersion, ...rest } = options;
  const queryParams = params ? `?${new URLSearchParams(params).toString()}` : "";

  const additionalHeaders = headers || { "Content-Type": "application/json" };

  const restPrefix = useAgileApi ? "rest/agile/1.0" : `rest/api/${apiVersion ?? "2"}`;
  const response = await jiraFetch(`${getBaseUrl()}/${restPrefix}${path}${queryParams}`, {
    headers: {
      Authorization: authorizationHeader,
      Accept: "application/json",
      ...additionalHeaders,
    },
    ...rest,
  });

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
  const response = await jiraFetch(uri, {
    headers: {
      Authorization: authorizationHeader,
    },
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

  const { origin, pathname, search } = new URL(url);
  const searchParams = new URLSearchParams(search);
  Object.entries(queryParams).forEach(([key, value]) => searchParams.set(key, value));

  const updatedUrl = `${origin}${pathname}?${searchParams.toString()}`;

  const response = await jiraFetch(updatedUrl, {
    headers: {
      Authorization: authorizationHeader,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
  });

  if (response.ok) {
    return response.json() as T;
  } else {
    const result = await response.json();
    throw new Error(JSON.stringify(result));
  }
}
