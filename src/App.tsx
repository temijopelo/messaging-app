// src/App.tsx
import { useEffect } from "react";
import { useState } from "react";
import { useAuth } from "./hooks/useAuth";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Chat from "./pages/Chat";
import LockBadge from "./components/LockBadge";
import { useRouter } from "./hooks/useRouter";
import Dashboard from "./pages/Dashboard";

export default function App() {
  const { user, loading, error, status, login, register, logout, clearError } =
    useAuth();
  const { view, navigate } = useRouter(!!user);
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setSelectedPeerId(null);
    }
  }, [user]);

  // Redirect on auth state change
  useEffect(() => {
    if (user && (view === "login" || view === "register")) {
      navigate("dashboard");
    }
    if (!user && view !== "login" && view !== "register") {
      navigate("login");
    }
  }, [user, view, navigate]);

  async function handleLogin(username: string, password: string) {
    setSelectedPeerId(null);
    const ok = await login(username, password);
    if (ok) navigate("chat");
  }

  async function handleRegister(username: string, password: string) {
    setSelectedPeerId(null);
    const ok = await register(username, username, password); // displayName = username
    if (ok) navigate("chat");
  }

  return (
    <div className="app-container">
      {/* ── Header ── */}
      <header className="app-header">
        <div className="app-header-content">
          <div
            className="app-header-left"
            onClick={() => user && navigate("dashboard")}
          >
            <span className="app-logo">WhisperBox</span>
            <LockBadge size="sm" label="E2EE" />
          </div>
          {user && (
            <div className="app-header-right">
              <span className="app-username">@{user.username}</span>
              <button onClick={logout} className="app-signout-btn">
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>

      {/* ── Banners ── */}
      {error && (
        <div className="app-banner app-error-banner">
          <span>⚠ {error}</span>
          <button onClick={clearError} className="app-dismiss-btn">
            ✕
          </button>
        </div>
      )}
      {status && (
        <div className="app-banner app-status-banner">
          <p>{status}</p>
        </div>
      )}

      {/* ── Pages ── */}
      <main className="app-main">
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
        {view === "dashboard" && user && (
          <Dashboard
            user={user}
            onNavigateToChat={(userId) => {
              setSelectedPeerId(userId);
              navigate("chat");
            }}
          />
        )}
        {view === "chat" && user && (
          <Chat
            user={user}
            initialPeerId={selectedPeerId}
            onBackToDashboard={() => {
              setSelectedPeerId(null);
              navigate("dashboard");
            }}
          />
        )}
      </main>
    </div>
  );
}
