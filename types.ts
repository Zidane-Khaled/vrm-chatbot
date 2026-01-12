export enum Emotion {
  Neutral = 'neutral',
  Happy = 'happy',
  Fun = 'fun',
  Sad = 'sad',
  Angry = 'angry',
  Surprised = 'surprised',
  Relaxed = 'relaxed'
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: Date;
  emotion?: Emotion; // Only model messages usually have emotions
}

export interface GenAIResponse {
  response: string;
  emotion: string;
}
