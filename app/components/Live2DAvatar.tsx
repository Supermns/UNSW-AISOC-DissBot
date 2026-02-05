"use client";

import {
  useEffect,
  useRef,
  forwardRef,
  useImperativeHandle,
} from "react";

export type AvatarHandle = {
  playReaction: (emotion: string, intensity?: string) => Promise<void>;
   setLipSync: (value01: number) => void;
};

type Live2DDisplayObject = {
  anchor?: { set: (x: number, y: number) => void };
  width: number;
  height: number;
  scale: { set: (x: number, y?: number) => void };
  position: { set: (x: number, y: number) => void };
  expression?: (nameOrIndex: string | number) => Promise<unknown> | unknown;
  motion?: (group: string, index?: number, priority?: number) => Promise<unknown> | unknown;
};

const EMOTION_TO_EXPRESSION: Record<string, string> = {
  neutral: "Normal.exp3.json",
  angry: "Angry.exp3.json",
  blushing: "Blushing.exp3.json",
  eyebrow: "EyebrowFlash.exp3.json",
  sad: "Sad.exp3.json",
  smile: "Smile.exp3.json",
  surprised: "Surprised.exp3.json",
};

const EMOTION_TO_MOTION: Record<string, string> = {
  angry: "Tap",
  surprised: "Tap",
  smile: "Flick",
  eyebrow: "Flick",
  neutral: "Idle",
  blushing: "Idle",
  sad: "Idle",
};

const Live2DAvatar = forwardRef<AvatarHandle>((_, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<Live2DDisplayObject | null>(null);
  const lipSyncRef = useRef(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let app: any = null;

    (async () => {
      try {
        if (disposed) return;

        const { Application, Ticker } = await import("pixi.js");
        app = new Application({
          resizeTo: container,
          transparent: true,
          antialias: true,
        });

        if (disposed) return;
        container.appendChild(app.view as HTMLCanvasElement);

        for (let i = 0; i < 100 && !(window as { Live2DCubismCore?: unknown }).Live2DCubismCore; i++) {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        if (!(window as { Live2DCubismCore?: unknown }).Live2DCubismCore) {
          throw new Error("Cubism runtime script did not load.");
        }

        const { Live2DModel } = await import("pixi-live2d-display/lib/cubism4");
        Live2DModel.registerTicker(Ticker);

        const model = (await Live2DModel.from("/live2d/Chitose/chitose.model3.json")) as unknown as Live2DDisplayObject;
        if (disposed) return;
        modelRef.current = model;

        const core = (model as any).internalModel?.coreModel;

        // per-frame override so lip-sync always happens regardless of expression
        app.ticker.add(() => {
          if (!core?.setParameterValueById) return;
          core.setParameterValueById("PARAM_MOUTH_OPEN_Y", lipSyncRef.current);
        });

        model.anchor?.set(0.5, 0.5);
        model.position.set(app.renderer.width * 0.5, app.renderer.height * 0.75);

        const scale = Math.min(
          app.renderer.width / Math.max(model.width, 1),
          app.renderer.height / Math.max(model.height, 1),
        ) * 1.05;
        model.scale.set(scale);

        app.stage.addChild(model);
        model.motion?.("Idle");
      } catch (error) {
        console.error("Failed to initialize Live2D avatar:", error);
      }
    })();

    return () => {
      disposed = true;
      app?.destroy(true, { children: true, texture: true, baseTexture: true });
    };
  }, []);

  useImperativeHandle(ref, () => ({
    async playReaction(emotion: string, intensity?: string) {
      console.log("Requested playReaction:", { emotion, intensity });
      const model = modelRef.current;
      if (!model) return;

      const expression = EMOTION_TO_EXPRESSION[emotion] ?? "Normal.exp3.json";

      try {
        await model.expression?.(expression);
        await new Promise((r) => setTimeout(r, 80));
      } catch (e) {
        console.error("Expression failed:", e, "expression:", expression);
      }

      const motion = EMOTION_TO_MOTION[emotion];
      if (!motion) return;

      try {
        await model.motion?.(motion, 0);
      } catch (e) {
        console.error("Motion failed:", e, "motion:", motion, "intensity:", intensity);
      }

      console.log("playReaction", { emotion, expression, motion: EMOTION_TO_MOTION[emotion] });
    },

    setLipSync(value01: number) {
      lipSyncRef.current = Math.max(0, Math.min(1, value01));
    },
  }));

  return <div ref={containerRef} style={{ width: "100%", height: "100%" }} />;
});

Live2DAvatar.displayName = "Live2DAvatar";

export function parseEmotion(raw: string) {
  const match = raw.match(/\[\[emotion=(\w+);intensity=(\w+)\]\]/);
  const clean = raw.replace(/\n?\[\[emotion=[\s\S]*?\]\]\s*$/, "").trim();

  return {
    cleanText: clean,
    emotion: match?.[1] ?? "neutral",
    intensity: match?.[2] ?? "low",
  };
}

export default Live2DAvatar;
