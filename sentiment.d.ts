declare module "sentiment" {
  export interface SentimentResult {
    score: number;
  }

  export default class Sentiment {
    analyze(text: string): SentimentResult;
  }
}
