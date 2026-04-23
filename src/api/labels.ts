import { request } from "./request";

type GetLabelsResponse = {
  values: string[];
};

type LabelSuggestion = {
  value: string;
};

type JqlSuggestionsResponse = {
  results: LabelSuggestion[];
};

function isJiraNotFoundError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  try {
    const data = JSON.parse(error.message) as { "status-code"?: number };
    return data["status-code"] === 404;
  } catch {
    return false;
  }
}

export async function getLabels() {
  try {
    const result = await request<GetLabelsResponse>("/label");
    return result?.values ?? [];
  } catch (error) {
    if (!isJiraNotFoundError(error)) {
      throw error;
    }
  }

  try {
    const response = await request<JqlSuggestionsResponse>("/jql/autocompletedata/suggestions", {
      params: { fieldName: "labels" },
    });
    const values =
      response?.results?.map((r) => r.value).filter((v): v is string => typeof v === "string" && v.length > 0) ?? [];
    return [...new Set(values)];
  } catch (fallbackError) {
    if (isJiraNotFoundError(fallbackError)) {
      return [];
    }
    throw fallbackError;
  }
}
