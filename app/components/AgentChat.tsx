"use client";

import { useCallback, useMemo, useState, useRef, useEffect } from "react";
import { useConversation } from "@elevenlabs/react";

type Props = {
  onAgentText: (text: string) => void;
  onSpeakingChange?: (speaking: boolean) => void;
};

function extractText(message: any): string | null {
  // ElevenLabs message payloads can vary by SDK version.
  // This extractor is defensive and tries common fields.
  if (!message) return null;

  if (typeof message === "string") return message;

  // Common shapes
  if (typeof message.message === "string") return message.message;
  if (typeof message.text === "string") return message.text;
  if (typeof message.content === "string") return message.content;

  // Sometimes nested
  if (message.message && typeof message.message === "object") {
    if (typeof message.message.text === "string") return message.message.text;
    if (typeof message.message.content === "string") return message.message.content;
  }

  // If it's an array of parts
  if (Array.isArray(message.parts)) {
    const joined = message.parts
      .map((p: any) => p?.text || p?.content || "")
      .filter(Boolean)
      .join(" ");
    return joined || null;
  }

  return null;
}

export default function AgentChat({ onAgentText, onSpeakingChange }: Props) {
  const agentId = process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID;
  const [lastError, setLastError] = useState<string>("");

  const conversation = useConversation({
    onConnect: () => {
      setLastError("");
      console.log("ElevenLabs connected");
    },
    onDisconnect: () => {
      console.log("ElevenLabs disconnected");
    },
    onMessage: (message) => {
      // Fire whenever the agent sends something.
        console.log("RAW MESSAGE:", message);
        const text = extractText(message);
        console.log("EXTRACTED TEXT:", text);
        if (text) onAgentText(text);

    //   const text = extractText(message);
    //   if (text) onAgentText(text);
    //   console.log("ElevenLabs message:", message);
    },
    onError: (err) => {
      console.error("ElevenLabs error:", err);
      setLastError(typeof err === "string" ? err : "Unknown error (check console)");
    },
  });

  // Speaking state smoothing
  const speakingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!onSpeakingChange) return;

    console.log("agent speaking?" + conversation.isSpeaking);

    // When ElevenLabs says "speaking", immediately set true
    if (conversation.isSpeaking) {
        onSpeakingChange(true);
        if (speakingTimeoutRef.current) {
        window.clearTimeout(speakingTimeoutRef.current);
        speakingTimeoutRef.current = null;
        }
        return;
    }

    // When it says "not speaking", wait a bit before turning off
    if (speakingTimeoutRef.current) {
        window.clearTimeout(speakingTimeoutRef.current);
    }

    speakingTimeoutRef.current = window.setTimeout(() => {
        onSpeakingChange(false);
        speakingTimeoutRef.current = null;
    }, 250); // can tune: 250–600ms
  }, [conversation.isSpeaking, onSpeakingChange]);

  useEffect(() => {
    return () => {
        if (speakingTimeoutRef.current) {
            window.clearTimeout(speakingTimeoutRef.current);
            speakingTimeoutRef.current = null;
        }
    };
    }, []);

  const statusLabel = useMemo(() => {
    // conversation.status is used in their example (e.g., 'connected')
    return conversation.status;
  }, [conversation.status]);

  const start = useCallback(async () => {
    try {
      setLastError("");

      if (!agentId) {
        setLastError("Missing NEXT_PUBLIC_ELEVENLABS_AGENT_ID in .env.local");
        return;
      }

      // IMPORTANT: request mic permission first (matches their working example)
      await navigator.mediaDevices.getUserMedia({ audio: true });

      await conversation.startSession({
        agentId,
        connectionType: "webrtc",
      });
    } catch (e: any) {
      console.error("Failed to start session:", e);
      setLastError(e?.message || "Failed to start session (check console)");
    }
  }, [conversation, agentId]);

  const stop = useCallback(async () => {
    try {
      await conversation.endSession();
    } catch (e) {
      console.error("Failed to end session:", e);
    }
  }, [conversation]);

  const isConnected = conversation.status === "connected";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={start} disabled={isConnected}>
          Start
        </button>
        <button onClick={stop} disabled={!isConnected}>
          Stop
        </button>
      </div>

      <div>Status: {statusLabel}</div>
      <div>Agent is {conversation.isSpeaking ? "speaking" : "listening"}</div>

      {lastError && (
        <div style={{ color: "crimson", fontSize: 12 }}>
          Error: {lastError}
        </div>
      )}
    </div>
  );
}
