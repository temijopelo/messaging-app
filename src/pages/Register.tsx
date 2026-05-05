// src/pages/Register.tsx

import { useState } from "react";
import type { CSSProperties } from "react";
import { colors, shared } from "../styles";

interface RegisterProps {
  onSubmit: (username: string, password: string) => void;
  onSwitch: () => void;
  loading: boolean;
}

export default function Register({
  onSubmit,
  onSwitch,
  loading,
}: RegisterProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");

  const mismatch = password2.length > 0 && password !== password2;
  const tooShort = password.length > 0 && password.length < 8;
  const canSubmit =
    !loading &&
    !!username &&
    !!password &&
    password === password2 &&
    password.length >= 8;

  return (
    <div style={styles.wrap}>
      <div style={{ ...shared.card, maxWidth: 440, width: "100%" }}>
        <div style={styles.icon}>🔑</div>
        <h2 style={styles.title}>Create account</h2>
        <p style={styles.sub}>
          Your encryption keys are generated locally and never leave this
          device.
        </p>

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
          placeholder="Password (min 8 characters)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          disabled={loading}
        />
        {tooShort && (
          <p style={styles.fieldError}>
            Password must be at least 8 characters.
          </p>
        )}
        <input
          style={{
            ...shared.input,
            borderColor: mismatch ? colors.red : undefined,
          }}
          type="password"
          placeholder="Confirm password"
          value={password2}
          onChange={(e) => setPassword2(e.target.value)}
          autoComplete="new-password"
          disabled={loading}
        />
        {mismatch && <p style={styles.fieldError}>Passwords do not match.</p>}

        <button
          style={{ ...shared.primaryBtn, opacity: canSubmit ? 1 : 0.55 }}
          onClick={() => onSubmit(username, password)}
          disabled={!canSubmit}
        >
          {loading
            ? "Generating keys & registering…"
            : "Create account & generate keys"}
        </button>

        <div style={styles.keyNote}>
          An RSA-2048 key pair will be generated in your browser using the Web
          Crypto API. Your private key is stored only in this device's IndexedDB
          — the server never sees it.
        </div>

        <p style={styles.switchText}>
          Already have an account?{" "}
          <span style={styles.link} onClick={onSwitch} role="button">
            Sign in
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
  fieldError: {
    fontSize: 12,
    color: colors.red,
    margin: "-8px 0 8px",
  },
  keyNote: {
    marginTop: 16,
    padding: "10px 14px",
    borderRadius: 8,
    background: colors.greenBg,
    border: `1px solid ${colors.greenBorder}`,
    fontSize: 12,
    color: colors.green,
    lineHeight: 1.6,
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
