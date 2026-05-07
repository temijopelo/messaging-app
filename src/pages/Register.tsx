// src/pages/Register.tsx

import { useState } from "react";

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
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-icon">🔑</div>
        <h2 className="auth-title">Create account</h2>
        <p className="auth-subtitle">
          Your encryption keys are generated locally and never leave this
          device.
        </p>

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
          <div>
            <input
              className="auth-input"
              type="password"
              placeholder="Password (min 8 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              disabled={loading}
            />
            {tooShort && (
              <p className="auth-error">
                Password must be at least 8 characters.
              </p>
            )}
          </div>

          <div>
            <input
              className="auth-input"
              type="password"
              placeholder="Confirm password"
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
              autoComplete="new-password"
              disabled={loading}
            />
            {mismatch && <p className="auth-error">Passwords do not match.</p>}
          </div>

          <button
            type="submit"
            disabled={!canSubmit}
            className="auth-btn auth-btn-primary"
          >
            {loading
              ? "Generating keys & registering…"
              : "Create account & generate keys"}
          </button>
        </form>

        <div className="auth-note">
          <p className="auth-note-text">
            An RSA-2048 key pair will be generated in your browser using the Web
            Crypto API. Your private key is stored only in this device's
            IndexedDB — the server never sees it.
          </p>
        </div>

        <p className="auth-switch-text">
          Already have an account?{" "}
          <button onClick={onSwitch} className="auth-switch-link">
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}
