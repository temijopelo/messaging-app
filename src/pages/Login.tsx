// src/pages/Login.tsx

import { useState } from "react";

interface LoginProps {
  onSubmit: (username: string, password: string) => void;
  onSwitch: () => void;
  loading: boolean;
}

export default function Login({ onSubmit, onSwitch, loading }: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const canSubmit = !loading && !!username && !!password;

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-icon">🔐</div>
        <h2 className="auth-title">Welcome back</h2>
        <p className="auth-subtitle">Sign in to your encrypted inbox</p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) onSubmit(username, password);
          }}
          className="auth-form"
        >
          <input
            className="auth-input"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            disabled={loading}
          />
          <input
            className="auth-input"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            disabled={loading}
          />

          <button
            type="submit"
            disabled={!canSubmit}
            className="auth-btn auth-btn-primary"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="auth-switch-text">
          Don't have an account?{" "}
          <button onClick={onSwitch} className="auth-switch-link">
            Register
          </button>
        </p>
      </div>
    </div>
  );
}
