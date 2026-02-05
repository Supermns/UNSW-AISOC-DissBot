import Sentiment from "sentiment";

const sentiment = new Sentiment();

export function inferEmotion(text: string) {
  const s = sentiment.analyze(text);

  const score = s.score; // negative = harsh, positive = playful
  const abs = Math.abs(score);

  // Intensity from magnitude
  let intensity: "low" | "med" | "high" = "low";
  if (abs >= 5) intensity = "high";
  else if (abs >= 2) intensity = "med";

  // Emotion mapping
  if (score <= -5) return { emotion: "angry", intensity };
  if (score <= -2) return { emotion: "sad", intensity: "med" };
  if (score < 0) return { emotion: "eyebrow", intensity: "low" };

  if (score >= 5) return { emotion: "smile", intensity };
  if (score >= 2) return { emotion: "blushing", intensity: "med" };

  if (isSurprised(text)) {
    return { emotion: "surprised", intensity: "med" };
  }

  return { emotion: "neutral", intensity: "low" };
}

function isSurprised(text: string) {
  return /(\?\!|\!\?|!!|\?\?)/.test(text);
}
