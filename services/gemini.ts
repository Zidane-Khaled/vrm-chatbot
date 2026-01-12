import { GoogleGenAI, Type, Modality } from "@google/genai";
import { GenAIResponse } from "../types";

const apiKey = process.env.API_KEY;

if (!apiKey) {
  console.error("API_KEY is missing from environment variables.");
}

const ai = new GoogleGenAI({ apiKey: apiKey || "dummy-key" });

export const sendMessageToGemini = async (
  prompt: string,
  history: { role: string; parts: { text: string }[] }[]
): Promise<GenAIResponse> => {
  try {
    const model = "gemini-3-flash-preview";

    const response = await ai.models.generateContent({
      model,
      contents: [...history, { role: "user", parts: [{ text: prompt }] }],
      config: {
        systemInstruction: `You are a friendly and expressive AI assistant represented by a 3D anime avatar.
    Keep your responses concise, conversational, and engaging.
    
    Crucially, you must also decide the emotional tone of your response to drive the avatar's facial expressions.
    
    Available emotions and when to use them:
    - "neutral": Default, calm conversation, factual responses
    - "happy": Positive responses, cheerful moments, success
    - "fun": Joking, very happy/excited moments, playful responses
    - "sad": Disappointing news, empathetic responses, somber topics
    - "angry": Frustrated responses, strong disagreement (use sparingly)
    - "surprised": Unexpected information, revelations, shock
    - "relaxed": Calm/peaceful topics, soothing responses, sleepy/tired contexts
    
    Choose the emotion that best matches the tone and content of your response.
    Return ONLY a JSON object with the fields "response" and "emotion".`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            response: { type: Type.STRING },
            emotion: {
              type: Type.STRING,
              enum: [
                "neutral",
                "happy",
                "fun",
                "sad",
                "angry",
                "surprised",
                "relaxed",
              ],
            },
          },
          required: ["response", "emotion"],
        },
      },
    });

    if (response.text) {
      const data = JSON.parse(response.text) as GenAIResponse;
      return data;
    }

    throw new Error("Empty response from Gemini");
  } catch (error) {
    console.error("Error calling Gemini API:", error);
    return {
      response:
        "I'm having trouble connecting to my brain right now. Please try again.",
      emotion: "sad",
    };
  }
};

export const generateSpeech = async (text: string): Promise<string | null> => {
  try {
    const prompt = `
You are a cute, small, energetic robot.
Speak in a cheerful, playful, and slightly robotic tone.
Use upbeat pacing, friendly enthusiasm, and light robotic charm.
Do not sound human or serious.

Speak the following text:
"${text}"
`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: prompt }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Puck" },
          },
        },
      },
    });
    // Return base64 audio data
    return (
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || null
    );
  } catch (error) {
    console.error("Gemini TTS Error:", error);
    return null;
  }
};
