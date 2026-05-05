// src/pages/Login.tsx

import { useState } from "react";
import type { CSSProperties } from "react";
import { colors, shared } from "../styles";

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
    <div style={styles.wrap}>
      <div style={shared.card}>
        <div style={styles.icon}>🔐</div>
        <h2 style={styles.title}>Welcome back</h2>
        <p style={styles.sub}>Sign in to your encrypted inbox</p>

        <input
          style={shared.input}
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          disabled={loading}
        />
        <input
          style={shared.input}
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          disabled={loading}
          onKeyDown={(e) =>
            e.key === "Enter" && canSubmit && onSubmit(username, password)
          }
        />

        <button
          style={{ ...shared.primaryBtn, opacity: canSubmit ? 1 : 0.55 }}
          onClick={() => onSubmit(username, password)}
          disabled={!canSubmit}
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>

        <p style={styles.switchText}>
          Don't have an account?{" "}
          <span style={styles.link} onClick={onSwitch} role="button">
            Register
          </span>
        </p>
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  wrap: {
    display: "flex",
    justifyContent: "center",
    paddingTop: 40,
  },
  icon: {
    fontSize: 40,
    textAlign: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: 600,
    textAlign: "center",
    margin: "0 0 8px",
    letterSpacing: "-0.02em",
    color: colors.text,
  },
  sub: {
    fontSize: 13,
    color: colors.textDim,
    textAlign: "center",
    margin: "0 0 24px",
    lineHeight: 1.5,
  },
  switchText: {
    fontSize: 13,
    color: colors.textDim,
    textAlign: "center",
    marginTop: 16,
  },
  link: {
    color: colors.green,
    cursor: "pointer",
    textDecoration: "underline",
  },
};
