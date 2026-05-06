// src/lib/router.ts
export type View = "login" | "register" | "inbox" | "compose";

const AUTH_ROUTES: View[] = ["inbox", "compose"];

export function getDefaultView(isAuthenticated: boolean): View {
  return isAuthenticated ? "inbox" : "login";
}

export function isAuthRoute(view: View): boolean {
  return AUTH_ROUTES.includes(view);
}
