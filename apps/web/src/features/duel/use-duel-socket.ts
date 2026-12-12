"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { duelReducer, initialDuelState, isOver, reconnectDelay, socketUrl, type DuelView, type ServerMessage } from "./model";

const PING_MS = 25_000;

// Nối WebSocket của một phòng khi người xem là người chơi (enabled), tự nối lại khi rớt (máy chủ cho 20 s ân hạn), ping
// 25 s một lần cho Cloudflare không đóng kết nối im lặng. Đóng hẳn khi phòng không còn (mã 4404) hoặc trận đã xong.
export function useDuelSocket(code: string, enabled: boolean, initial: DuelView | null) {
  const [state, dispatch] = useReducer(duelReducer, initialDuelState);
  const socket = useRef<WebSocket | null>(null);
  const over = useRef(false);

  useEffect(() => {
    if (initial) dispatch({ type: "room", room: initial, receivedAt: Date.now() });
  }, [initial]);

  useEffect(() => {
    over.current = isOver(state.room);
  }, [state.room]);

  useEffect(() => {
    if (!enabled) return;
    let attempt = 0;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;

    function connect() {
      dispatch({ type: "connecting" });
      const ws = new WebSocket(socketUrl(window.location, code));
      socket.current = ws;
      ws.onopen = () => {
        attempt = 0;
        dispatch({ type: "open" });
        ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('{"t":"ping"}'), PING_MS);
      };
      ws.onmessage = (event) => {
        try {
          dispatch({ type: "message", message: JSON.parse(String(event.data)) as ServerMessage, receivedAt: Date.now() });
        } catch {
          // tin hỏng: bỏ qua
        }
      };
      ws.onclose = (event) => {
        clearInterval(ping);
        socket.current = null;
        const gone = event.code === 4404 || event.code === 1008;
        dispatch({ type: "closed", gone });
        // Bị từ chối mãi (không còn ghế, phiên hết hạn): thôi sau ~30 s thay vì thử mãi.
        if (stopped || gone || over.current || attempt > 12) return;
        retry = setTimeout(connect, reconnectDelay(attempt++));
      };
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      clearInterval(ping);
      socket.current?.close(1000);
      socket.current = null;
    };
  }, [code, enabled]);

  const answer = useCallback((q: number, shown: number) => {
    // Chỉ nhận lựa chọn khi gửi được ngay (đang nối lại thì nút vẫn bấm lại được sau).
    const ws = socket.current;
    if (ws?.readyState !== WebSocket.OPEN) return;
    dispatch({ type: "select", q, shown });
    ws.send(JSON.stringify({ t: "answer", q, o: shown }));
  }, []);

  return { state, answer };
}
