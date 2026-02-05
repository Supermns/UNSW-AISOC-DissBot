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

export default function Page() {
  const avatarRef = useRef<AvatarHandle>(null);
  const [lastLine, setLastLine] = useState("");

  const onAgentText = (raw: string) => {
    setLastLine(raw);

    const { emotion, intensity } = inferEmotion(raw);
    console.log("Inferred emotion:", emotion, "intensity:", intensity);
    avatarRef.current?.playReaction(emotion, intensity);
  };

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
        // Switch target every 80–140ms (natural syllable-ish cadence)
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
