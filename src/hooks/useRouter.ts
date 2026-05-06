// src/hooks/useRouter.ts
import { useState, useCallback } from "react";

export type View = "login" | "register" | "inbox" | "compose";

const AUTH_ROUTES: View[] = ["inbox", "compose"];

export function getDefaultView(isAuthenticated: boolean): View {
  return isAuthenticated ? "inbox" : "login";
}

export function isAuthRoute(view: View): boolean {
  return AUTH_ROUTES.includes(view);
}

interface UseRouterReturn {
  view: View;
  navigate: (view: View) => void;
}

export function useRouter(isAuthenticated: boolean): UseRouterReturn {
  const [view, setView] = useState<View>(() => getDefaultView(isAuthenticated));

  const navigate = useCallback(
    (newView: View) => {
      if (isAuthRoute(newView) && !isAuthenticated) {
        setView("login");
        return;
      }
      setView(newView);
    },
    [isAuthenticated],
  );

  return { view, navigate };
}
