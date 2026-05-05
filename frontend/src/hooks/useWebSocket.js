import { useEffect, useRef, useCallback, useState } from 'react';
import { useAuth } from './useAuth';

const RECONNECT_DELAYS = [1000, 2000, 4000, 8000, 16000, 30000];
const MAX_RECONNECT_DELAY = 60000;

export function useWebSocket(options = {}) {
  const {
    url,
    onMessage,
    onOpen,
    onClose,
    onError,
    autoReconnect = true,
    heartbeatInterval = 30000,
  } = options;

  const { user } = useAuth();
  const wsRef = useRef(null);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const heartbeatTimerRef = useRef(null);
  const mountedRef = useRef(true);
  const [connected, setConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState(null);

  const getWebSocketUrl = useCallback(() => {
    if (url) return url;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    return `${protocol}//${host}/ws`;
  }, [url]);

  const clearTimers = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
  }, []);

  const connect = useCallback(() => {
    if (!mountedRef.current) return;

    const token = localStorage.getItem('token');
    if (!token) return;

    const wsUrl = getWebSocketUrl();
    const ws = new WebSocket(`${wsUrl}?token=${token}`);

    ws.onopen = (event) => {
      if (!mountedRef.current) {
        ws.close();
        return;
      }
      reconnectAttemptRef.current = 0;
      setConnected(true);
      wsRef.current = ws;

      if (onOpen) onOpen(event);

      // Start heartbeat
      if (heartbeatInterval > 0) {
        heartbeatTimerRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, heartbeatInterval);
      }
    };

    ws.onmessage = (event) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(event.data);

        // Handle pong
        if (data.type === 'pong') return;

        setLastMessage(data);
        if (onMessage) onMessage(data);
      } catch {
        // If raw string, pass through
        setLastMessage({ raw: event.data });
        if (onMessage) onMessage(event.data);
      }
    };

    ws.onclose = (event) => {
      setConnected(false);
      wsRef.current = null;
      clearTimers();

      if (onClose) onClose(event);

      // Auto-reconnect
      if (autoReconnect && mountedRef.current && event.code !== 1000) {
        const delay = RECONNECT_DELAYS[reconnectAttemptRef.current] || MAX_RECONNECT_DELAY;
        reconnectAttemptRef.current++;
        reconnectTimerRef.current = setTimeout(connect, delay);
      }
    };

    ws.onerror = (event) => {
      if (onError) onError(event);
    };
  }, [getWebSocketUrl, onMessage, onOpen, onClose, onError, autoReconnect, heartbeatInterval, clearTimers]);

  const send = useCallback((data) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(typeof data === 'string' ? data : JSON.stringify(data));
      return true;
    }
    return false;
  }, []);

  const disconnect = useCallback(() => {
    autoReconnect = false;
    clearTimers();
    if (wsRef.current) {
      wsRef.current.close(1000, 'Client disconnecting');
      wsRef.current = null;
    }
    setConnected(false);
  }, [clearTimers]);

  useEffect(() => {
    mountedRef.current = true;
    connect();

    return () => {
      mountedRef.current = false;
      autoReconnect = false;
      clearTimers();
      if (wsRef.current) {
        wsRef.current.close(1000, 'Component unmounted');
        wsRef.current = null;
      }
      setConnected(false);
    };
  }, [connect, clearTimers]);

  return {
    connected,
    lastMessage,
    send,
    disconnect,
    reconnect: connect,
  };
}