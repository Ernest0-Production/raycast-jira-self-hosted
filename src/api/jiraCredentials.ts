import { getPreferenceValues } from "@raycast/api";
import fetch from "node-fetch";

import { User } from "./users";

type JiraCredentials = {
  siteUrl: string;
  authorizationHeader: string;
  myself: User;
};

export const jiraWithApiToken = {
  authorize: async () => {
    const { siteUrl, token, email } = getPreferenceValues();

    let hostname;
    try {
      hostname = new URL(siteUrl).hostname;
    } catch (error) {
      // If the URL isn't valid, assume a hostname was entered directly
      hostname = siteUrl;
    }

    const authorizationHeader = `Bearer ${token}`;

    // const myselfResponse = await fetch(`https://${hostname}/rest/api/2/myself`, {
    //   headers: {
    //     Authorization: authorizationHeader,
    //     Accept: "application/json",
    //   },
    // });

    try {
      // const myself = (await myselfResponse.json()) as User;
      jiraCredentials = {
        siteUrl: siteUrl,
        authorizationHeader: authorizationHeader,
        myself: {
          name: "EBabayan",
          displayName: "Ernest",
        },
      };
    } catch (error) {
      throw new Error(
        `Error authenticating with Jira. Error code:. Please check your credentials in the extension preferences.`,
      );
    }
    return token;
  },
};

let jiraCredentials: JiraCredentials | null = null;

export function getJiraCredentials() {
  if (!jiraCredentials) {
    throw new Error("getJiraCredentials must be used when authenticated");
  }

  return jiraCredentials;
}
