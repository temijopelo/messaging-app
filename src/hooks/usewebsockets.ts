// src/hooks/useWebSocket.ts
//
// Manages the WhisperBox WebSocket connection.
// Reconnects automatically with exponential back-off.
// Exposes a stable `sendWsMessage` so the chat window can prefer WS over REST.

import { useEffect, useRef, useCallback, useState } from "react";
import type { ApiMessage } from "../api/whisperbox";

const WS_BASE = "wss://whisperbox.koyeb.app";

export type WsStatus = "connecting" | "connected" | "disconnected";

export interface IncomingWsMessage {
  type: "message.new" | "message.delivered" | "presence" | string;
  data?: ApiMessage;
  payload?: ApiMessage; // some servers nest differently
  [key: string]: unknown;
}

interface UseWebSocketOptions {
  token: string | null;
  onMessage: (msg: ApiMessage) => void;
}

export function useWebSocket({ token, onMessage }: UseWebSocketOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCount = useRef(0);
  const mountedRef = useRef(true);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage; // always latest callback without re-subscribing

  const [status, setStatus] = useState<WsStatus>("disconnected");

  const connect = useCallback(() => {
    if (!token || !mountedRef.current) return;

    // Close any stale socket
    if (wsRef.current && wsRef.current.readyState < 2) {
      wsRef.current.close();
    }

    setStatus("connecting");

    // Token passed as query param (common pattern for WS auth)
    const ws = new WebSocket(
      `${WS_BASE}/ws?token=${encodeURIComponent(token)}`,
    );
    wsRef.current = ws;

    ws.onopen = () => {
      if (!mountedRef.current) {
        ws.close();
        return;
      }
      retryCount.current = 0;
      setStatus("connected");

      // Some servers expect a greeting / auth frame after connect
      try {
        ws.send(JSON.stringify({ type: "auth", token }));
      } catch {
        /* non-fatal */
      }
    };

    ws.onmessage = (event: MessageEvent) => {
      if (!mountedRef.current) return;
      try {
        const frame: IncomingWsMessage = JSON.parse(event.data as string);

        // Normalise: message may be at frame.data or frame.payload or root
        const apiMsg: ApiMessage | undefined =
          (frame.data as ApiMessage) ??
          (frame.payload as ApiMessage) ??
          (frame.id ? (frame as unknown as ApiMessage) : undefined);

        if (
          apiMsg &&
          (frame.type === "message.new" ||
            frame.type === "message.send" ||
            frame.type === "message.receive" ||
            frame.id)
        ) {
          onMessageRef.current(apiMsg);
        }
      } catch {
        // non-JSON frames (ping/pong text) — ignore
      }
    };

    ws.onerror = () => {
      setStatus("disconnected");
    };

    ws.onclose = () => {
      if (!mountedRef.current) return;
      setStatus("disconnected");
      // Exponential back-off: 1s, 2s, 4s, 8s … max 30s
      const delay = Math.min(1000 * 2 ** retryCount.current, 30_000);
      retryCount.current++;
      retryRef.current = setTimeout(connect, delay);
    };
  }, [token]);

  useEffect(() => {
    mountedRef.current = true;
    if (token) connect();

    return () => {
      mountedRef.current = false;
      if (retryRef.current) clearTimeout(retryRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [connect, token]);

  /**
   * Send a message via WebSocket (preferred over REST when connected).
   * Returns true if sent over WS, false if caller should fall back to REST.
   */
  const sendWsMessage = useCallback(
    (
      to: string,
      payload: {
        ciphertext: string;
        iv: string;
        encryptedKey: string;
        encryptedKeyForSelf: string;
      },
    ): boolean => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      try {
        ws.send(JSON.stringify({ type: "message.send", to, payload }));
        return true;
      } catch {
        return false;
      }
    },
    [],
  );

  return { status, sendWsMessage };
}
