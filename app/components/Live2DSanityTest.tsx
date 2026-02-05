"use client";

import { useEffect, useRef, useState } from "react";

type Live2DDisplayObject = {
  internalModel?: {
    settings?: {
      expressions?: Array<{ name?: string; Name?: string }>;
      motions?: Record<string, unknown>;
    };
  };
  anchor?: { set: (x: number, y: number) => void };
  width: number;
  height: number;
  scale: { set: (x: number, y?: number) => void };
  position: { set: (x: number, y: number) => void };
  expression?: (nameOrIndex: string | number) => Promise<unknown> | unknown;
  motion?: (group: string, index?: number, priority?: number) => Promise<unknown> | unknown;
};

export default function Live2DSanityTest() {
  const containerRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<Live2DDisplayObject | null>(null);

  const [loaded, setLoaded] = useState(false);
  const [debugInfo, setDebugInfo] = useState<string>("");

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

        model.anchor?.set(0.5, 0.5);
        model.position.set(app.renderer.width * 0.5, app.renderer.height * 0.75);

        const modelWidth = Math.max(model.width, 1);
        const modelHeight = Math.max(model.height, 1);
        const s = Math.min(app.renderer.width / modelWidth, app.renderer.height / modelHeight) * 0.7;
        model.scale.set(s);

        app.stage.addChild(model);

        const settings = model.internalModel?.settings;
        if (settings) {
          const exprNames = [
            "Angry.exp3.json",
            "Blushing.exp3.json",
            "EyebrowFlash.exp3.json",
            "Normal.exp3.json",
            "Sad.exp3.json",
            "Smile.exp3.json",
            "Surprised.exp3.json",
          ];
          const motionGroups = settings.motions ? Object.keys(settings.motions) : [];
          setDebugInfo(
            `Expressions: ${exprNames.join(", ") || "(none found)"}\n` +
              `Motion groups: ${motionGroups.join(", ") || "(none found)"}`,
          );
        } else {
          setDebugInfo("No internal settings found (still ok).");
        }

        setLoaded(true);
      } catch (error) {
        console.error("Failed to initialize Live2D sanity test:", error);
      }
    })();

    return () => {
      disposed = true;
      app?.destroy(true, { children: true, texture: true, baseTexture: true });
    };
  }, []);

  const playExpression = async (nameOrIndex: string | number) => {
    const model = modelRef.current;
    if (!model?.expression) return;

    try {
      await model.expression(nameOrIndex);
    } catch (e) {
      console.error("Expression failed:", e);
      alert("Expression failed. Check console + expression names in model3.json.");
    }
  };

  const playMotion = async (group: string, index = 0) => {
    const model = modelRef.current;
    if (!model?.motion) return;

    try {
      await model.motion(group, index);
    } catch (e) {
      console.error("Motion failed:", e);
      alert("Motion failed. Check console + motion groups in model3.json.");
    }
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, height: "80vh" }}>
      <div
        ref={containerRef}
        style={{ width: "100%", height: "100%", border: "1px solid #333", borderRadius: 8 }}
      />

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ fontWeight: 700 }}>Live2D Sanity Test</div>

        <button disabled={!loaded} onClick={() => playExpression(5)}>
          Expression (index 0)
        </button>

        <button disabled={!loaded} onClick={() => playExpression("Smile.exp3.json")}>
          Expression "exp_happy" (change to your model's name)
        </button>

        <button disabled={!loaded} onClick={() => playMotion("Idle", 0)}>
          Motion Idle[0] (change group if needed)
        </button>

        <button disabled={!loaded} onClick={() => playMotion("TapBody", 0)}>
          Motion TapBody[0] (change group if needed)
        </button>

        <button disabled={!loaded} onClick={() => modelRef.current?.motion?.("Idle")}>
          Try motion("Idle") shorthand
        </button>

        <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, opacity: 0.85 }}>{debugInfo}</pre>

        <div style={{ fontSize: 12, opacity: 0.85 }}>
          Tip: If buttons error, open <b>model3.json</b> and copy exact expression/motion names.
        </div>
      </div>
    </div>
  );
}
