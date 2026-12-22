import { matchPath } from "react-router-dom";

export type Page = "home" | "global-feed" | "feed" | "catalog" | "my-projects" | "members" | "settings" | "my-posts" | "notifications" | "profile-settings";

export const POST_DETAILS_ROUTE = "/projects/:projectId/posts/:postId";

export function postPath(projectId: string, postId: string): string {
  return `/projects/${projectId}/posts/${postId}`;
}

export function pagePath(page: Page, projectId: string): string {
  if (!projectId && ["feed", "members", "settings"].includes(page)) return "/projects";
  switch (page) {
    case "home": return "/";
    case "global-feed": return "/feed";
    case "catalog": return "/projects";
    case "my-projects": return "/my/projects";
    case "feed": return `/projects/${projectId}/posts`;
    case "members": return `/projects/${projectId}/members`;
    case "settings": return `/projects/${projectId}/settings`;
    case "my-posts": return "/my/posts";
    case "notifications": return "/notifications";
    case "profile-settings": return "/profile/settings";
  }
}

export function pageFromPath(pathname: string): Page {
  const globalPages: Record<string, Page> = {
    "/": "home", "/feed": "global-feed", "/projects": "catalog", "/my/projects": "my-projects",
    "/my/posts": "my-posts", "/notifications": "notifications", "/profile/settings": "profile-settings",
  };
  if (globalPages[pathname]) return globalPages[pathname];
  const section = matchPath("/projects/:projectId/:section", pathname)?.params.section;
  return section === "members" ? "members" : section === "settings" ? "settings" : "feed";
}
