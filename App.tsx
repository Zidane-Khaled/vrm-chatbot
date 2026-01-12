import React, { useState, useCallback, useRef } from 'react';
import { Avatar } from './components/Avatar';
import { ChatInterface } from './components/ChatInterface';
import { sendMessageToGemini, generateSpeech } from './services/gemini';
import { decodeBase64, decodeAudioData } from './utils/audio';
import { ChatMessage, Emotion } from './types';
import { AlertCircle } from 'lucide-react';

const App: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [currentEmotion, setCurrentEmotion] = useState<Emotion>(Emotion.Neutral);
  const [customVrmUrl, setCustomVrmUrl] = useState<string | undefined>(undefined);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Audio refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const stopAudio = () => {
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch (e) {
        // Ignore errors if already stopped
      }
      audioSourceRef.current = null;
    }
    setIsSpeaking(false);
  };

  const playAudioResponse = async (text: string) => {
    try {
      // 1. Get Base64 Audio from Gemini
      const base64Audio = await generateSpeech(text);
      if (!base64Audio) return;

      // 2. Initialize Audio Context if needed (must be after user interaction)
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ 
            sampleRate: 24000 // Gemini TTS uses 24kHz
        });
      }
      const ctx = audioContextRef.current;

      // Ensure context is running (sometimes it suspends)
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      // 3. Decode Audio
      const pcmData = decodeBase64(base64Audio);
      const buffer = await decodeAudioData(pcmData, ctx);

      // 4. Play
      stopAudio(); // Stop any previous playback

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      
      source.onended = () => {
        setIsSpeaking(false);
      };

      audioSourceRef.current = source;
      source.start();
      setIsSpeaking(true);

    } catch (e) {
      console.error("Audio Playback Error", e);
      setIsSpeaking(false);
    }
  };

  const handleSendMessage = useCallback(async (text: string) => {
    stopAudio(); // Stop talking if user interrupts

    // Add user message
    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: text,
      timestamp: new Date()
    };
    
    setMessages(prev => [...prev, userMessage]);
    setIsLoading(true);
    // Don't set isSpeaking to true here, wait for audio or text fallback
    setError(null);

    // Prepare history for API
    const history = messages.slice(-10).map(m => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }]
    }));

    try {
      const { response, emotion } = await sendMessageToGemini(text, history);

      const botMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        text: response,
        timestamp: new Date(),
        emotion: emotion as Emotion
      };

      setMessages(prev => [...prev, botMessage]);
      setCurrentEmotion(emotion as Emotion);

      // Try to generate and play speech
      // If speech fails or takes too long, we might want a fallback, 
      // but for now we'll just try to play it.
      await playAudioResponse(response);

    } catch (e) {
      console.error(e);
      setError("Failed to get response from AI. Please check your connection or API key.");
      setIsSpeaking(false);
      setCurrentEmotion(Emotion.Sad);
    } finally {
      setIsLoading(false);
    }
  }, [messages]);

  const handleFileUpload = (file: File) => {
    if (customVrmUrl) {
      URL.revokeObjectURL(customVrmUrl);
    }
    const url = URL.createObjectURL(file);
    setCustomVrmUrl(url);
  };

  return (
    <div className="h-screen w-full flex flex-col md:flex-row overflow-hidden bg-slate-900 text-white">
      {/* Left Panel: 3D Avatar */}
      <div className="h-[50vh] md:h-full md:w-[60%] lg:w-[70%] relative p-4 bg-slate-900">
         <Avatar 
            currentEmotion={currentEmotion} 
            vrmUrl={customVrmUrl} 
            isSpeaking={isSpeaking}
         />
         
         {/* Instruction Overlay */}
         <div className="absolute top-6 left-6 max-w-sm pointer-events-none opacity-60 hover:opacity-100 transition-opacity">
           <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-500 drop-shadow-sm">
            VRM ChatBot
           </h1>
           <p className="text-xs text-gray-300 mt-1">
             created by Zidane Khaled
           </p>
         </div>

         {error && (
           <div className="absolute top-6 right-6 bg-red-500/20 border border-red-500 text-red-100 px-4 py-2 rounded-lg flex items-center gap-2 text-sm backdrop-blur-md">
             <AlertCircle size={16} />
             {error}
           </div>
         )}
      </div>

      {/* Right Panel: Chat */}
      <div className="h-[50vh] md:h-full md:w-[40%] lg:w-[30%] shadow-2xl z-10">
        <ChatInterface 
          messages={messages} 
          onSendMessage={handleSendMessage} 
          isLoading={isLoading}
          onFileUpload={handleFileUpload}
        />
      </div>
    </div>
  );
};

export default App;