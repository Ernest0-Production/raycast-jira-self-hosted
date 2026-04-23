import { getPreferenceValues } from "@raycast/api";
import { fetch as undiciFetch, Agent, type RequestInit } from "undici";

const insecureDispatcher = (() => {
  const { insecureSSL } = getPreferenceValues<{ insecureSSL: boolean }>();
  return insecureSSL ? new Agent({ connect: { rejectUnauthorized: false } }) : undefined;
})();

export function jiraFetch(input: string | URL, init?: RequestInit) {
  return undiciFetch(input, {
    ...init,
    ...(insecureDispatcher ? { dispatcher: insecureDispatcher } : {}),
  });
}

export type { RequestInit } from "undici";
