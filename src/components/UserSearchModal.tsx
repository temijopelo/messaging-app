// src/components/UserSearchModal.tsx
import { useState } from "react";
import type { CSSProperties } from "react";
import { User } from "../types";
import * as API from "../api/whisperbox";
import { colors } from "../styles";

interface UserSearchModalProps {
  user: User;
  onClose: () => void;
  onSelectUser: (profile: API.UserProfile) => void;
}

export default function UserSearchModal({
  user,
  onClose,
  onSelectUser,
}: UserSearchModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<API.UserProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  async function handleSearch() {
    if (!searchQuery.trim()) return;
    setSearching(true);
    setError("");
    try {
      const results = await API.searchUsers(searchQuery);
      setSearchResults(results.filter((u) => u.username !== user.username));
    } catch {
      setError("Failed to search users");
    } finally {
      setSearching(false);
    }
  }

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={styles.header}>
          <h2 style={styles.title}>Start a conversation</h2>
          <button style={styles.closeBtn} onClick={onClose}>
            ✕
          </button>
        </div>

        {error && <div style={styles.errorBox}>{error}</div>}

        <div style={styles.searchBox}>
          <input
            style={styles.searchInput}
            placeholder="Search by username..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleSearch();
            }}
            autoFocus
          />
          <button style={styles.searchBtn} onClick={() => void handleSearch()}>
            {searching ? "..." : "Search"}
          </button>
        </div>

        {searchResults.length > 0 && (
          <div style={styles.results}>
            {searchResults.map((profile) => (
              <button
                key={profile.id}
                style={styles.resultItem}
                onClick={() => {
                  onSelectUser(profile);
                  onClose();
                }}
              >
                <div style={styles.resultContent}>
                  <p style={styles.resultUsername}>@{profile.username}</p>
                  <p style={styles.resultDisplay}>{profile.display_name}</p>
                </div>
                <span style={styles.resultArrow}>→</span>
              </button>
            ))}
          </div>
        )}

        {searchQuery && searchResults.length === 0 && !searching && (
          <div style={styles.noResults}>No users found for "{searchQuery}"</div>
        )}
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.6)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  },
  modal: {
    background: colors.bgSurface,
    border: `1px solid ${colors.border}`,
    borderRadius: 16,
    width: "90%",
    maxWidth: 420,
    maxHeight: "80vh",
    display: "flex",
    flexDirection: "column",
    boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "20px 20px 16px",
    borderBottom: `1px solid ${colors.border}`,
  },
  title: {
    fontSize: 16,
    fontWeight: 600,
    margin: 0,
    color: colors.text,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: "50%",
    border: `1px solid ${colors.border}`,
    background: "transparent",
    color: colors.textMuted,
    fontSize: 16,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "background 0.15s",
  },
  errorBox: {
    margin: "12px",
    padding: "10px 14px",
    background: colors.redBg,
    border: `1px solid ${colors.redBorder}`,
    color: colors.red,
    fontSize: 12,
    borderRadius: 8,
  },
  searchBox: {
    display: "flex",
    gap: 8,
    padding: "16px",
  },
  searchInput: {
    flex: 1,
    padding: "10px 14px",
    borderRadius: 8,
    border: `1px solid ${colors.border}`,
    background: colors.bg,
    color: colors.text,
    fontSize: 14,
    outline: "none",
  },
  searchBtn: {
    padding: "10px 16px",
    borderRadius: 8,
    border: "none",
    background: colors.green,
    color: "#000",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
  results: {
    flex: 1,
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
  },
  resultItem: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "12px 16px",
    borderBottom: `1px solid ${colors.border}`,
    background: "transparent",
    borderLeft: "none",
    borderRight: "none",
    borderTop: "none",
    cursor: "pointer",
    transition: "background 0.1s",
    textAlign: "left",
  },
  resultContent: {
    flex: 1,
  },
  resultUsername: {
    fontSize: 14,
    fontWeight: 500,
    margin: 0,
    color: colors.text,
  },
  resultDisplay: {
    fontSize: 12,
    margin: "2px 0 0",
    color: colors.textDim,
  },
  resultArrow: {
    color: colors.green,
    fontSize: 16,
  },
  noResults: {
    textAlign: "center",
    padding: "32px 16px",
    color: colors.textDim,
    fontSize: 13,
  },
};
