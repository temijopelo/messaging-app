// src/App.tsx
import { useEffect } from "react";
import type { CSSProperties } from "react";
import { useAuth } from "./hooks/useAuth";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Inbox from "./pages/Inbox";
import Compose from "./pages/Compose";
import LockBadge from "./components/LockBadge";
import { useRouter } from "./hooks/useRouter";

export default function App() {
  const { user, loading, error, status, login, register, logout, clearError } =
    useAuth();
  const { view, navigate } = useRouter(!!user);

  // Redirect on auth state change
  useEffect(() => {
    if (user && (view === "login" || view === "register")) {
      navigate("inbox");
    }
    if (!user && view !== "login" && view !== "register") {
      navigate("login");
    }
  }, [user]);

  async function handleLogin(username: string, password: string) {
    const ok = await login(username, password);
    if (ok) navigate("inbox");
  }

  async function handleRegister(username: string, password: string) {
    const ok = await register(username, username, password); // displayName = username
    if (ok) navigate("inbox");
  }

  return (
    <div style={styles.app}>
      {/* ── Header ── */}
      <header style={styles.header}>
        <div
          style={styles.headerLeft}
          onClick={() => user && navigate("inbox")}
        >
          <span style={styles.logoEmoji}>🔒</span>
          <span style={styles.logoText}>WhisperBox</span>
          <LockBadge size="sm" label="E2EE" />
        </div>
        {user && (
          <div style={styles.headerRight}>
            <span style={styles.username}>@{user.username}</span>
            <button style={styles.navBtn} onClick={() => navigate("inbox")}>
              Inbox
            </button>
            <button style={styles.navBtn} onClick={() => navigate("compose")}>
              + Compose
            </button>
            <button style={styles.logoutBtn} onClick={logout}>
              Sign out
            </button>
          </div>
        )}
      </header>

      {/* ── Banners ── */}
      {error && (
        <div style={styles.errorBanner}>
          <span>⚠ {error}</span>
          <button style={styles.dismissBtn} onClick={clearError}>
            ✕
          </button>
        </div>
      )}
      {status && <div style={styles.statusBanner}>{status}</div>}

      {/* ── Pages ── */}
      <main style={styles.main}>
        {view === "login" && (
          <Login
            onSubmit={handleLogin}
            onSwitch={() => navigate("register")}
            loading={loading}
          />
        )}
        {view === "register" && (
          <Register
            onSubmit={handleRegister}
            onSwitch={() => navigate("login")}
            loading={loading}
          />
        )}
        {view === "inbox" && user && <Inbox user={user} />}
        {view === "compose" && user && (
          <Compose
            user={user}
            onSent={() => navigate("inbox")}
            onCancel={() => navigate("inbox")}
          />
        )}
      </main>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  app: {
    minHeight: "100vh",
    fontFamily: '"Geist", "Inter", system-ui, sans-serif',
    background: "#0a0a0f",
    color: "#e8e8f0",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "0 24px",
    height: 56,
    borderBottom: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(10,10,20,0.95)",
    backdropFilter: "blur(12px)",
    position: "sticky",
    top: 0,
    zIndex: 100,
  },
  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    cursor: "pointer",
  },
  logoEmoji: { fontSize: 20 },
  logoText: {
    fontSize: 16,
    fontWeight: 600,
    letterSpacing: "-0.02em",
    color: "#e8e8f0",
  },
  headerRight: { display: "flex", alignItems: "center", gap: 10 },
  username: { fontSize: 13, color: "#666" },
  navBtn: {
    padding: "6px 14px",
    borderRadius: 8,
    border: "1px solid rgba(255,255,255,0.12)",
    background: "rgba(255,255,255,0.05)",
    color: "#e8e8f0",
    fontSize: 13,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  logoutBtn: {
    padding: "6px 12px",
    borderRadius: 8,
    border: "none",
    background: "transparent",
    color: "#555",
    fontSize: 13,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  errorBanner: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "10px 24px",
    background: "rgba(220,50,50,0.15)",
    borderBottom: "1px solid rgba(220,50,50,0.25)",
    color: "#f87171",
    fontSize: 13,
  },
  dismissBtn: {
    background: "none",
    border: "none",
    color: "#f87171",
    cursor: "pointer",
    fontSize: 16,
    fontFamily: "inherit",
  },
  statusBanner: {
    padding: "8px 24px",
    background: "rgba(34,197,130,0.1)",
    borderBottom: "1px solid rgba(34,197,130,0.2)",
    color: "#22c582",
    fontSize: 13,
  },
  main: {
    maxWidth: 760,
    margin: "0 auto",
    padding: "32px 24px",
  },
};
