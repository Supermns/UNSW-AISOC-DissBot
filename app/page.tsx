// import { Conversation } from './components/conversation';

// export default function Home() {
//   return (
//     <main className="flex min-h-screen flex-col items-center justify-between p-24">
//       <div className="z-10 max-w-5xl w-full items-center justify-between font-mono text-sm">
//         <h1 className="text-4xl font-bold mb-8 text-center">
//           ElevenLabs Agents
//         </h1>
//         <Conversation />
//       </div>
//     </main>
//   );
// }

// import Live2DSanityTest from "./components/Live2DSanityTest";

// export default function Page() {
//   return (
//     <main style={{ padding: 16 }}>
//       <Live2DSanityTest />
//     </main>
//   );
// }

"use client";

import { useRef, useState, useEffect } from "react";
import AgentChat from "./components/AgentChat";
import Live2DAvatar, { AvatarHandle } from "./components/Live2DAvatar";
import { inferEmotion } from "./components/inferEmotion";

// Turn type + buffer
type Turn = {
  role: "user" | "assistant";
  text: string;
  ts: number;
};

const ROUNDS_PER_JUDGE = 5; // after 'x' user->assistant rounds

export default function Page() {
  const turnsRef = useRef<Turn[]>([]);
  const [rounds, setRounds] = useState(0);

  const [judgeResult, setJudgeResult] = useState<null | {
    score: number;
    verdict: string;
    best_line?: string;
    tip?: string;
  }>(null);

  const [judgeLoading, setJudgeLoading] = useState(false);

  // Helper to push turns
  const pushTurn = (role: Turn["role"], text: string) => {
    turnsRef.current.push({ role, text, ts: Date.now() });

    // keep buffer from growing forever
    if (turnsRef.current.length > 40) {
      turnsRef.current = turnsRef.current.slice(-40);
    }
  };

  const avatarRef = useRef<AvatarHandle>(null);
  const [lastLine, setLastLine] = useState("");

  const onAgentText = (raw: string) => {
    setLastLine(raw);

    // Store assistant output
    pushTurn("assistant", raw);

    // Infer emotion and trigger reaction
    const { emotion, intensity } = inferEmotion(raw);
    console.log("Inferred emotion:", emotion, "intensity:", intensity);
    avatarRef.current?.playReaction(emotion, intensity);

    // Count a round when assistant speaks (assumes user spoke before)
    setRounds((r) => r + 1);
  };

  // Trigger judge every 5 rounds
  useEffect(() => {
    if (rounds === 0) return;
    if (rounds % ROUNDS_PER_JUDGE !== 0) return;

    const runJudge = async () => {
      try {
        setJudgeLoading(true);
        setJudgeResult(null);

        // last 5 rounds = ~10 turns (user+assistant), but we will just take the last 12 safely
        const turns = turnsRef.current.slice(-12);

        const res = await fetch("/api/judge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ turns }),
        });

        if (!res.ok) {
          const text = await res.text();
          throw new Error(text || "Judge failed");
        }

        const data = await res.json();
        setJudgeResult(data);
      } catch (e) {
        console.error(e);
        setJudgeResult({
          score: 0,
          verdict: "Judge is unavailable right now � keep cooking ??",
        });
      } finally {
        setJudgeLoading(false);
      }
    };

    runJudge();
  }, [rounds]);

  const speakingRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  const mouth = useRef({
    value: 0,
    target: 0,
    nextSwitchAt: 0,
    open: false,
  });

  const FLAP_OPEN_MIN = 0.35;   // minimum open during an "open" flap
  const FLAP_OPEN_MAX = 0.75;   // maximum open during an "open" flap
  const FLAP_CLOSED = 0.05;     // not fully shut (looks more natural)
  const MIN_WHILE_SPEAKING = 0.12; // keeps it from looking dead
  const SMOOTH = 0.35;          // higher = smoother but less snappy

  function randBetween(a: number, b: number) {
    return a + Math.random() * (b - a);
  }

  const startFlapLoop = () => {
    if (rafRef.current) return;

    const tick = (t: number) => {
      // If not speaking, glide to closed
      if (!speakingRef.current) {
        mouth.current.target = 0;
      } else {
        // Switch target every 80�140ms (natural syllable-ish cadence)
        if (t >= mouth.current.nextSwitchAt) {
          mouth.current.open = !mouth.current.open;

          if (mouth.current.open) {
            mouth.current.target = randBetween(FLAP_OPEN_MIN, FLAP_OPEN_MAX);
          } else {
            mouth.current.target = FLAP_CLOSED;
          }

          mouth.current.nextSwitchAt = t + randBetween(80, 140);
        }

        // Ensure minimum openness while speaking
        mouth.current.target = Math.max(mouth.current.target, MIN_WHILE_SPEAKING);
      }

      // Smooth toward target
      mouth.current.value =
        mouth.current.value + (mouth.current.target - mouth.current.value) * SMOOTH;

      avatarRef.current?.setLipSync(mouth.current.value);

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    startFlapLoop();
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, []);

  // callback passed to AgentChat
  const handleSpeakingChange = (speaking: boolean) => {
    speakingRef.current = speaking;
  };

  return (
    <>
      <div style={{ position: "relative", width: "100%", height: "100vh", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0 }}>
          <Live2DAvatar ref={avatarRef} />
        </div>

        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            padding: 16,
            background: "linear-gradient(to top, rgba(0,0,0,0.7), rgba(0,0,0,0.05))",
            color: "white",
          }}
        >
          <AgentChat onAgentText={onAgentText} onSpeakingChange={handleSpeakingChange} />
          <div style={{ marginTop: 12, fontSize: 16, lineHeight: 1.4 }}>
            <div>
              <b>AI:</b> {lastLine}
            </div>
          </div>
        </div>
      </div>

      {(judgeLoading || judgeResult) && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            display: "grid",
            placeItems: "center",
            background: "rgba(0,0,0,0.45)",
            zIndex: 50,
          }}
          onClick={() => setJudgeResult(null)}
        >
          <div
            style={{
              width: 420,
              maxWidth: "90vw",
              background: "#111",
              border: "1px solid #333",
              borderRadius: 14,
              padding: 16,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {judgeLoading ? (
              <div style={{ fontSize: 18 }}>Scoring your disses�</div>
            ) : judgeResult ? (
              <>
                <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                  <div style={{ fontSize: 44, fontWeight: 800 }}>
                    {judgeResult.score}/10
                  </div>
                  <div style={{ opacity: 0.8 }}>
                    after {ROUNDS_PER_JUDGE} rounds
                  </div>
                </div>

                <div style={{ marginTop: 10, fontSize: 16 }}>
                  {judgeResult.verdict}
                </div>

                {judgeResult.best_line && (
                  <div style={{ marginTop: 10, opacity: 0.9 }}>
                    <b>Best line:</b> {judgeResult.best_line}
                  </div>
                )}

                {judgeResult.tip && (
                  <div style={{ marginTop: 8, opacity: 0.9 }}>
                    <b>Tip:</b> {judgeResult.tip}
                  </div>
                )}

                <div style={{ marginTop: 14, display: "flex", gap: 8 }}>
                  <button onClick={() => setJudgeResult(null)}>Continue</button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}


// "use client";
// import dynamic from "next/dynamic";

// const Live2DSanityTest = dynamic(() => import("./components/Live2DSanityTest"), {
//   ssr: false,
// });

// export default function Page() {
//   return (
//     <main style={{ padding: 16 }}>
//       <Live2DSanityTest />
//     </main>
//   );
// }

