import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Mic, Square, Loader2 } from 'lucide-react';

interface VoiceRecorderProps {
  onRecordingComplete: (base64Audio: string) => void;
  maxDuration?: number; // seconds
}

export default function VoiceRecorder({ onRecordingComplete, maxDuration = 60 }: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const [analyserData, setAnalyserData] = useState<number[]>(new Array(24).fill(0));
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    analyserRef.current = null;
    streamRef.current = null;
  }, []);

  useEffect(() => {
    return cleanup;
  }, [cleanup]);

  const updateWaveform = useCallback(() => {
    if (!analyserRef.current) return;
    const data = new Uint8Array(analyserRef.current.frequencyBinCount);
    analyserRef.current.getByteFrequencyData(data);
    
    // Sample 24 bars from the frequency data
    const bars: number[] = [];
    const step = Math.floor(data.length / 24);
    for (let i = 0; i < 24; i++) {
      bars.push(data[i * step] / 255);
    }
    setAnalyserData(bars);
    animFrameRef.current = requestAnimationFrame(updateWaveform);
  }, []);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: { 
          echoCancellation: true, 
          noiseSuppression: true,
          sampleRate: 44100 
        } 
      });
      streamRef.current = stream;

      // Set up audio analyser for waveform
      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
          ? 'audio/webm;codecs=opus' 
          : 'audio/webm'
      });
      
      chunksRef.current = [];
      
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = reader.result as string;
          onRecordingComplete(base64);
        };
        reader.readAsDataURL(blob);
        cleanup();
      };

      mediaRecorder.start(100);
      mediaRecorderRef.current = mediaRecorder;
      setIsRecording(true);
      setDuration(0);

      // Start timer
      timerRef.current = setInterval(() => {
        setDuration(prev => {
          if (prev >= maxDuration - 1) {
            stopRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);

      // Start waveform animation
      updateWaveform();
    } catch (err) {
      console.error('Microphone access denied:', err);
    }
  }, [maxDuration, onRecordingComplete, cleanup, updateWaveform]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setDuration(0);
    setAnalyserData(new Array(24).fill(0));
  }, []);

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (isRecording) {
    return (
      <div className="flex items-center gap-3 bg-red-500/10 border border-red-500/30 rounded-2xl px-4 py-3 w-full">
        <div className="flex items-center gap-1.5 flex-1 h-8 overflow-hidden">
          {analyserData.map((v, i) => (
            <div
              key={i}
              className="w-1 bg-red-400 rounded-full transition-all duration-75"
              style={{ 
                height: `${Math.max(4, v * 32)}px`,
                opacity: 0.4 + v * 0.6
              }}
            />
          ))}
        </div>
        <span className="text-red-400 text-xs font-mono tabular-nums min-w-[3rem] text-right">
          {formatTime(duration)}
        </span>
        <button
          onClick={stopRecording}
          className="p-2 bg-red-500 rounded-full hover:bg-red-400 transition-colors flex-shrink-0"
        >
          <Square className="w-3 h-3 text-white fill-white" />
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={startRecording}
      className="p-4 hover:bg-white/10 rounded-2xl transition-colors text-white/60 hover:text-white"
      title="Record voice message"
    >
      <Mic className="w-5 h-5" />
    </button>
  );
}
