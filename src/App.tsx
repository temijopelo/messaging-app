// src/App.tsx
//
// Slim shell. Auth state lives in useAuth; page logic lives in each page component.
// App.tsx handles only: layout, route switching, global banners.

import type { CSSProperties } from "react";
import { useState } from "react";

import { useAuth } from "./hooks/useAuth";
import LockBadge from "./components/LockBadge";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Inbox from "./pages/Inbox";
import Compose from "./pages/Compose";
import { colors } from "./styles";

type View = "login" | "register" | "inbox" | "compose";

// ─── App ─────────────────────────────────────────────────────────────────────

export default function App() {
  const { user, loading, error, status, login, register, logout, clearError } =
    useAuth();

  // Start at inbox if already logged in (session restored), otherwise login
  const [view, setView] = useState<View>(() => (user ? "inbox" : "login"));

  async function handleLogin(username: string, password: string) {
    const ok = await login(username, password);
    if (ok) setView("inbox");
    console.log(username, password, "deets");
  }

  async function handleRegister(username: string, password: string) {
    const ok = await register(username, username, password);
    if (ok) setView("inbox");
  }

  function handleLogout() {
    logout();
    setView("login");
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div style={styles.app}>
      <Header
        username={user?.username}
        onLogout={handleLogout}
        onCompose={() => setView("compose")}
        onInbox={() => setView("inbox")}
      />

      {/* Global error banner */}
      {error && (
        <div style={styles.errorBanner} role="alert">
          <span>⚠ {error}</span>
          <button
            onClick={clearError}
            style={styles.dismissBtn}
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {/* Status / progress banner */}
      {status && (
        <div style={styles.statusBanner} role="status">
          <span style={styles.statusDot} />
          {status}
        </div>
      )}

      <main style={styles.main}>
        {view === "login" && (
          <Login
            onSubmit={handleLogin}
            onSwitch={() => setView("register")}
            loading={loading}
          />
        )}

        {view === "register" && (
          <Register
            onSubmit={handleRegister}
            onSwitch={() => setView("login")}
            loading={loading}
          />
        )}

        {view === "inbox" && user && <Inbox user={user} />}

        {view === "compose" && user && (
          <Compose
            user={user}
            onSent={() => setView("inbox")}
            onCancel={() => setView("inbox")}
          />
        )}
      </main>
    </div>
  );
}

// ─── Header ──────────────────────────────────────────────────────────────────

interface HeaderProps {
  username?: string;
  onLogout: () => void;
  onCompose: () => void;
  onInbox: () => void;
}

function Header({ username, onLogout, onCompose, onInbox }: HeaderProps) {
  return (
    <header style={styles.header}>
      <div
        style={styles.headerLeft}
        onClick={onInbox}
        role="button"
        tabIndex={0}
      >
        <span style={styles.logo}>🔒</span>
        <span style={styles.logoText}>WhisperBox</span>
        <LockBadge size="sm" animated label="E2EE" />
      </div>

      {username && (
        <div style={styles.headerRight}>
          <span style={styles.username}>@{username}</span>
          <button style={styles.composeBtn} onClick={onCompose}>
            + Compose
          </button>
          <button style={styles.logoutBtn} onClick={onLogout}>
            Sign out
          </button>
        </div>
      )}
    </header>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles: Record<string, CSSProperties> = {
  app: {
    minHeight: "100vh",
    fontFamily: '"Geist", "Inter", system-ui, sans-serif',
    background: colors.bg,
    color: colors.text,
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "0 24px",
    height: 56,
    borderBottom: `1px solid ${colors.border}`,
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
  logo: { fontSize: 20 },
  logoText: {
    fontSize: 16,
    fontWeight: 600,
    letterSpacing: "-0.02em",
    color: colors.text,
  },
  headerRight: { display: "flex", alignItems: "center", gap: 12 },
  username: { fontSize: 13, color: colors.textMuted },
  composeBtn: {
    padding: "6px 14px",
    borderRadius: 8,
    border: `1px solid ${colors.borderStrong}`,
    background: colors.bgHover,
    color: colors.text,
    fontSize: 13,
    cursor: "pointer",
    fontWeight: 500,
    fontFamily: "inherit",
  },
  logoutBtn: {
    padding: "6px 12px",
    borderRadius: 8,
    border: "1px solid transparent",
    background: "transparent",
    color: colors.textDim,
    fontSize: 13,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  errorBanner: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "10px 24px",
    background: colors.redBg,
    borderBottom: `1px solid ${colors.redBorder}`,
    color: colors.red,
    fontSize: 13,
  },
  dismissBtn: {
    background: "none",
    border: "none",
    color: colors.red,
    cursor: "pointer",
    fontSize: 16,
    lineHeight: 1,
    fontFamily: "inherit",
  },
  statusBanner: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "8px 24px",
    background: colors.greenBg,
    borderBottom: `1px solid ${colors.greenBorder}`,
    color: colors.green,
    fontSize: 13,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: "50%",
    background: "#22c582",
    flexShrink: 0,
    animation: "wb-pulse 1.5s ease-in-out infinite",
  },
  main: {
    maxWidth: 760,
    margin: "0 auto",
    padding: "32px 24px",
  },
};
