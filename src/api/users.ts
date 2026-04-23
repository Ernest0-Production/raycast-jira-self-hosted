import { Avatar } from "./avatar";
import { autocomplete, request } from "./request";

export type User = {
  name: string;
  avatarUrls?: Avatar;
  displayName: string;
};

export async function getUsers() {
  // Jira Server/DC uses the `username` param for user search.
  // The "." wildcard returns all users accessible to the current user.
  const result = await request<User[]>("/user/search", { params: { username: ".", maxResults: "200" } });
  return result ?? [];
}

export function getMyself() {
  return request<User>("/myself");
}

export async function autocompleteUsers(autocompleteURL: string, query: string) {
  return autocomplete<Promise<User[]>>(autocompleteURL, { username: query });
}
