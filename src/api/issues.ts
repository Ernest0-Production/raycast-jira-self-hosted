import fs from "fs";

import { format } from "date-fns";
import FormData from "form-data";

import { IssueFormValues } from "../components/CreateIssueForm";
import { CustomFieldSchema, getCustomFieldValue } from "../helpers/issues";

import { Project } from "./projects";
import { autocomplete, getAuthenticatedUri, request } from "./request";
import { User } from "./users";

export type IssueType = {
  id: string;
  iconUrl: string;
  name: string;
  subtask: boolean;
};

export type Priority = { id: string; name: string; iconUrl: string; statusColor: string };

export async function getIssuePriorities() {
  return request<Priority[]>("/priority");
}

type CreateIssueParams = {
  customFields?: Record<string, CustomField>;
};

type CreateIssueResponse = {
  id: string;
  key: string;
};

export async function createIssue(values: IssueFormValues, { customFields }: CreateIssueParams) {
  const jsonValues: Record<string, unknown> = {
    summary: values.summary,
    issuetype: { id: values.issueTypeId },
    project: { id: values.projectId },
  };

  if (values.description) {
    // Jira Server/DC REST API v2 expects a plain string for description
    jsonValues.description = values.description;
  }

  if (values.parent) {
    jsonValues.parent = {
      key: values.parent,
    };
  }

  if (values.assigneeId) {
    jsonValues.assignee = { name: values.assigneeId };
  }

  if (values.priorityId) {
    jsonValues.priority = { id: values.priorityId };
  }

  if (values.labels && values.labels.length > 0) {
    jsonValues.labels = values.labels;
  }

  if (values.components && values.components.length > 0) {
    jsonValues.components = values.components.map((component) => {
      return { id: component };
    });
  }

  if (values.fixVersions && values.fixVersions.length > 0) {
    jsonValues.fixVersions = values.fixVersions.map((component) => {
      return { id: component };
    });
  }

  if (values.dueDate) {
    jsonValues.duedate = format(values.dueDate, "yyyy-MM-dd");
  }

  if (customFields) {
    Object.entries(values).forEach(([key, value]) => {
      // TODO: add prefix
      if (key.startsWith("customfield_") && value) {
        const fieldSchema = customFields[key].schema.custom as CustomFieldSchema;
        jsonValues[key] = getCustomFieldValue(fieldSchema, value);
      }
    });
  }

  const body = {
    update: {},
    fields: jsonValues,
  };

  return request<CreateIssueResponse>("/issue", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export enum StatusCategoryKey {
  indeterminate = "indeterminate",
  new = "new",
  done = "done",
  unknown = "unknown",
}

type IssueStatus = {
  id: string;
  name: string;
  statusCategory?: {
    id: string;
    key: StatusCategoryKey;
    name: string;
    colorName: string;
  };
};

type IssueWatches = {
  isWatching: boolean;
};

export type Issue = {
  id: string;
  key: string;
  fields: {
    summary: string;
    issuetype: IssueType;
    priority: Priority | null;
    assignee: User | null;
    project: Project | null;
    updated: string;
    status: IssueStatus;
    watches: IssueWatches;
    subtasks?: Issue[];
    parent?: Issue;
  };
};

export const resolveIssueTypeIconUris = async (issuetype: IssueType) => {
  const resolvedIconUri = await getAuthenticatedUri(issuetype.iconUrl, "image/jpeg");
  issuetype.iconUrl = resolvedIconUri;

  return issuetype;
};

type GetIssuesResponse = {
  issues: Issue[];
};

async function resolveUserAvatars(...users: (User | null | undefined)[]) {
  await Promise.all(
    users.map(async (user) => {
      if (user?.avatarUrls?.["32x32"]) {
        user.avatarUrls["32x32"] = await getAuthenticatedUri(user.avatarUrls["32x32"], "image/jpeg");
      }
    }),
  );
}

export async function getIssues({ jql } = { jql: "" }) {
  const params = {
    fields: "summary,updated,issuetype,status,priority,assignee,project,watches,subtasks,parent",
    startAt: "0",
    maxResults: "30",
    validateQuery: "warn",
    jql,
  };

  const result = await request<GetIssuesResponse>("/search", { params });

  if (!result?.issues) {
    return result?.issues;
  }

  const resolvedIssues = await Promise.all(
    result.issues.map(async (issue) => {
      issue.fields.issuetype.iconUrl = await getAuthenticatedUri(issue.fields.issuetype.iconUrl, "image/jpeg");
      if (issue.fields.assignee?.avatarUrls?.["32x32"]) {
        issue.fields.assignee.avatarUrls["32x32"] = await getAuthenticatedUri(
          issue.fields.assignee.avatarUrls["32x32"],
          "image/jpeg",
        );
      }
      return issue;
    }),
  );

  return resolvedIssues;
}

export type Schema = {
  type: string;
  custom: string;
  customId: string;
};

export type CustomField = {
  required: boolean;
  schema: Schema;
  name: string;
  key: string;
  allowedValues: unknown[];
  autoCompleteUrl?: string;
  hasDefaultValue?: boolean;
  defaultValue?: unknown;
};

export type IssueTypeWithCustomFields = IssueType & {
  fields: Record<string, CustomField>;
};

type GetCreateIssueMetadataResponse = {
  projects: {
    id: string;
    key: string;
    issuetypes: IssueTypeWithCustomFields[];
  }[];
};

export async function getCreateIssueMetadataSummary(projectId: string): Promise<IssueTypeWithCustomFields[]> {
  const result = await request<GetCreateIssueMetadataResponse>(`/issue/createmeta`, {
    params: { projectIds: projectId },
  });

  return result?.projects?.[0]?.issuetypes ?? [];
}

export async function getCreateIssueMetadata(
  projectId: string,
  issueTypeId: string,
): Promise<IssueTypeWithCustomFields[]> {
  const result = await request<GetCreateIssueMetadataResponse>(`/issue/createmeta`, {
    params: {
      projectIds: projectId,
      issuetypeIds: issueTypeId,
      expand: "projects.issuetypes.fields",
    },
  });

  return result?.projects?.[0]?.issuetypes ?? [];
}

export async function updateIssue(issueIdOrKey: string, body: Record<string, unknown>) {
  return request(`/issue/${issueIdOrKey}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export type Transition = {
  id: string;
  name: string;
  to: { id: string; name: string; iconUrl: string };
};

export async function getIssueTransitions(issueIdOrKey: string) {
  const data = await request<{ transitions: Transition[] }>(`/issue/${issueIdOrKey}/transitions`);
  return data?.transitions;
}

export async function createIssueTransition(issueIdOrKey: string, transitionId: string) {
  return request(`/issue/${issueIdOrKey}/transitions`, {
    method: "POST",
    body: JSON.stringify({ transition: { id: transitionId } }),
  });
}

export async function updateIssueAssignee(issueIdOrKey: string, username: string | null) {
  return request(`/issue/${issueIdOrKey}/assignee`, {
    method: "PUT",
    body: JSON.stringify({ name: username }),
  });
}

export async function startWatchingIssue(issueIdOrKey: string) {
  return request(`/issue/${issueIdOrKey}/watchers`, {
    method: "POST",
  });
}

export async function stopWatchingIssue(issueIdOrKey: string, username: string) {
  return request(`/issue/${issueIdOrKey}/watchers`, {
    method: "DELETE",
    params: { username: username },
  });
}

export type Worklog = {
  id: string;
  timeSpentSeconds: number;
  started: string;
};

export function addWorklog(
  issueIdOrKey: string,
  body: { started: string; timeSpentSeconds: number; comment?: string },
) {
  const payload: Record<string, unknown> = {
    started: body.started,
    timeSpentSeconds: body.timeSpentSeconds,
  };
  if (body.comment) {
    payload.comment = body.comment;
  }
  return request<Worklog>(`/issue/${issueIdOrKey}/worklog`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getIssueEditMetadata(issueIdOrKey: string) {
  return request<{ fields: { assignee: { autoCompleteUrl: string } } }>(`/issue/${issueIdOrKey}/editmeta`);
}

type IssueFields = { [K in keyof Issue["fields"]]: Issue["fields"][K] };

export type Version = { id: string; name: string };

export type Component = { id: string; name: string };

export type Attachment = {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  content: string;
  thumbnail?: string;
  created: string;
  author: User;
};

export type Timetracking = {
  originalEstimate?: string;
  remainingEstimate?: string;
  timeSpent?: string;
};

export type IssueDetail = Issue & {
  names: Record<string, string>;
  schema: Record<string, Schema>;
  fields: IssueFields & {
    description: string;
    reporter: User;
    created: string;
    fixVersions: Version[];
    labels: string[];
    components: Component[];
    parent?: Issue;
    duedate: string | null;
    attachment: Attachment[];
    timetracking?: Timetracking | null;
  } & Record<string, unknown>;
  renderedFields: Record<string, string | null | undefined>;
};

export async function getIssue(issueIdOrKey: string) {
  const params = { expand: "transitions,names,schema,renderedFields" };

  const issue = await request<IssueDetail>(`/issue/${issueIdOrKey}`, { params });

  if (!issue) {
    return issue;
  }

  issue.fields.issuetype.iconUrl = await getAuthenticatedUri(issue.fields.issuetype.iconUrl, "image/jpeg");
  if (issue.fields.parent) {
    issue.fields.parent.fields.issuetype.iconUrl = await getAuthenticatedUri(
      issue.fields.parent.fields.issuetype.iconUrl,
      "image/jpeg",
    );
  }

  await resolveUserAvatars(issue.fields.assignee, issue.fields.reporter);

  return issue;
}

type AutocompleteIssueLinksResult = {
  sections: {
    issues: {
      id: string;
      key: string;
      summaryText: string;
    }[];
  }[];
};

export function autocompleteIssueLinks(autocompleteUrl: string, queryParams: Record<string, string>) {
  return autocomplete<AutocompleteIssueLinksResult>(autocompleteUrl, queryParams);
}

export function addAttachment(issueIdOrKey: string, path: string) {
  const formData = new FormData();
  const { size } = fs.statSync(path);
  const stream = fs.createReadStream(path);

  formData.append("file", stream, { knownLength: size });

  return request(`/issue/${issueIdOrKey}/attachments`, {
    method: "POST",
    body: formData,
    headers: { "X-Atlassian-Token": "no-check" },
  });
}
