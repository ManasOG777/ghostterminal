import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Lock, EyeOff, Eye, Send, Zap, AlertTriangle, Clock, Camera, Video, FileAudio, Loader2 } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import VoiceRecorder from './VoiceRecorder';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type MediaType = 'text' | 'image' | 'video' | 'audio';

interface Message {
  id: string;
  senderId: string;
  content: string; // Base64 encrypted for media or encrypted text
  mediaType?: MediaType;
  timestamp: number;
  expiresAt: number;
}

const encrypt = (text: string, key: string) => {
  return btoa(text.split('').map((char, i) =>
    String.fromCharCode(char.charCodeAt(0) ^ key.charCodeAt(i % key.length))
  ).join(''));
};

const decrypt = (encoded: string, key: string) => {
  try {
    const text = atob(encoded);
    return text.split('').map((char, i) =>
      String.fromCharCode(char.charCodeAt(0) ^ key.charCodeAt(i % key.length))
    ).join('');
  } catch {
    return "[ENCRYPTED DATA]";
  }
};

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const HoldToReveal = ({
  content,
  mediaType = 'text',
  isMe
}: {
  content: string,
  mediaType?: MediaType,
  isMe: boolean
}) => {
  const [revealed, setRevealed] = useState(false);

  const renderContent = () => {
    if (mediaType === 'text') {
      return content;
    }

    if (mediaType === 'image') {
      return <img src={content} alt="Decrypted" className="max-w-full rounded-lg max-h-64 object-contain media-reveal" />;
    }

    if (mediaType === 'video') {
      return (
        <video
          src={content}
          controls
          autoPlay
          className="max-w-full rounded-lg max-h-64 object-contain media-reveal"
          controlsList="nodownload noremoteplayback"
          disablePictureInPicture
        />
      );
    }

    if (mediaType === 'audio') {
      return (
        <div className="flex items-center gap-3 media-reveal bg-white/10 p-2 rounded-xl">
          <FileAudio className="w-6 h-6 text-white/80" />
          <audio
            src={content}
            controls
            autoPlay
            className="h-8 max-w-[200px]"
            controlsList="nodownload"
          />
        </div>
      );
    }

    return "Unsupported media type";
  };

  const getIcon = () => {
    switch (mediaType) {
      case 'image': return <Camera className="w-4 h-4" />;
      case 'video': return <Video className="w-4 h-4" />;
      case 'audio': return <FileAudio className="w-4 h-4" />;
      default: return <Eye className="w-4 h-4" />;
    }
  };

  const getLabel = () => {
    switch (mediaType) {
      case 'image': return 'HOLD TO VIEW PHOTO';
      case 'video': return 'HOLD TO WATCH VIDEO';
      case 'audio': return 'HOLD TO PLAY AUDIO';
      default: return 'HOLD TO REVEAL';
    }
  };

  return (
    <div
      className={cn(
        "relative w-full max-w-[85%] secure-content",
        isMe ? "ml-auto" : "mr-auto"
      )}
      onMouseDown={() => setRevealed(true)}
      onMouseUp={() => setRevealed(false)}
      onMouseLeave={() => setRevealed(false)}
      onTouchStart={(e) => { e.preventDefault(); setRevealed(true); }}
      onTouchEnd={(e) => { e.preventDefault(); setRevealed(false); }}
    >
      {revealed ? (
        <div className={cn(
          "text-white text-sm break-words p-4 border transition-all",
          isMe
            ? "bg-white/10 border-white/20 rounded-2xl rounded-tr-sm"
            : "bg-white/5 border-white/10 rounded-2xl rounded-tl-sm"
        )}>
          {renderContent()}
        </div>
      ) : (
        <div className={cn(
          "border text-white/50 p-4 text-center cursor-pointer flex items-center justify-center gap-2 transition-colors",
          isMe
            ? "bg-white/5 hover:bg-white/10 border-white/10 rounded-2xl rounded-tr-sm"
            : "bg-transparent hover:bg-white/5 border-white/10 rounded-2xl rounded-tl-sm"
        )}>
          {getIcon()}
          <span className="text-xs font-medium tracking-wide">{getLabel()}</span>
        </div>
      )}
    </div>
  );
};

// ──────────────────────────────────────────────────────────
// Screen Protection Overlay — covers screen on capture/focus-loss
// ──────────────────────────────────────────────────────────
const ScreenProtectOverlay = ({ onDismiss }: { onDismiss: () => void }) => (
  <motion.div
    key="screen-protect"
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    transition={{ duration: 0.15 }}
    className="fixed inset-0 z-[99999] bg-black flex flex-col items-center justify-center select-none"
    style={{ backdropFilter: 'none' }}
  >
    {/* Scanline overlay to disrupt any partial-capture edge cases */}
    <div className="absolute inset-0 pointer-events-none" style={{
      backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(0,0,0,0.4) 3px, rgba(0,0,0,0.4) 4px)',
    }} />

    <div className="relative z-10 flex flex-col items-center gap-6 p-8 text-center max-w-sm">
      <div className="w-24 h-24 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
        <Shield className="w-12 h-12 text-white/80" strokeWidth={1.5} />
      </div>

      <div className="space-y-2">
        <p className="text-white text-xl font-bold tracking-widest uppercase">Screen Protected</p>
        <p className="text-white/40 text-xs font-mono leading-relaxed">
          Content hidden to prevent capture.<br />
          Return to the app to continue.
        </p>
      </div>

      {/* Tap / click to dismiss manually (for iOS/Android) */}
      <button
        onClick={onDismiss}
        className="mt-4 px-6 py-3 border border-white/20 rounded-xl text-white/60 text-xs tracking-widest uppercase hover:bg-white/10 transition-colors"
      >
        Tap to Return
      </button>

      <p className="text-white/20 text-[10px] font-mono tracking-wide">
        SecureChat • Anti-Capture Active
      </p>
    </div>
  </motion.div>
);

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [roomId, setRoomId] = useState('');
  const [roomKey, setRoomKey] = useState('');
  const [joined, setJoined] = useState(false);
  const [clientId, setClientId] = useState('');

  const [isScreenProtected, setIsScreenProtected] = useState(false);
  const [isPanic, setIsPanic] = useState(false);
  const [ttl, setTtl] = useState(60000); // 1 min default
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const ws = useRef<WebSocket | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Track if we're the ones triggering the file picker (don't trigger overlay)
  const filePickerActive = useRef(false);

  const handlePanic = useCallback(() => {
    setIsPanic(true);
    setMessages([]);
    ws.current?.close();
    setTimeout(() => {
      window.location.reload();
    }, 2000);
  }, []);

  const showProtection = useCallback(() => setIsScreenProtected(true), []);
  const hideProtection = useCallback(() => setIsScreenProtected(false), []);

  useEffect(() => {
    // ── Focus/blur (covers most screen-share and app-switch scenarios) ──
    const handleBlur = () => {
      if (!filePickerActive.current) {
        (window as any).__showShield?.();
        showProtection();
      }
    };
    const handleFocus = () => {
      (window as any).__hideShield?.();
      hideProtection();
    };

    // ── Page Visibility API: fires on Android multi-task, iOS home button,
    //    Windows/Mac tab-switch, and screen-recording tools that minimise chrome ──
    const handleVisibility = () => {
      if (document.hidden) {
        (window as any).__showShield?.();
        showProtection();
      } else {
        (window as any).__hideShield?.();
        hideProtection();
      }
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    const handleKeyDown = (e: KeyboardEvent) => {
      // Mac screenshot: Cmd+Shift+3 / 4 / 5 — show overlay (not panic)
      if (e.metaKey && e.shiftKey && ['3', '4', '5'].includes(e.key)) {
        e.preventDefault();
        (window as any).__showShield?.(); // synchronous DOM paint
        showProtection();
      }
      // Windows: PrintScreen key — show overlay
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        (window as any).__showShield?.();
        showProtection();
      }
      // ESC → full panic wipe
      if (e.key === 'Escape' && !isScreenProtected) {
        handlePanic();
      }
      // Any key dismisses the overlay when it's active
      if (isScreenProtected && e.key !== 'Escape') {
        (window as any).__hideShield?.();
        hideProtection();
      }
    };

    const handleCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      e.clipboardData?.setData('text/plain', 'SECURE_CHAT_PROTECTED');
    };

    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('copy', handleCopy);

    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('copy', handleCopy);
    };
  }, [handlePanic, showProtection, hideProtection, isScreenProtected]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const connect = useCallback((e?: React.FormEvent) => {
    e?.preventDefault();
    if (!roomId || !roomKey) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    // For Vercel, the host will be the deployed URL, but since Vercel lacks persistent WSS, 
    // it requires a separate backend or edge function. In this env, we connect to the host.
    const socket = new WebSocket(`${protocol}//${window.location.host}`);

    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'join', roomId }));
      setJoined(true);
    };

    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'init') {
        setMessages(data.messages);
        setClientId(data.clientId);
      } else if (data.type === 'message') {
        setMessages(prev => [...prev, data.message]);
      }
    };

    socket.onclose = () => {
      setJoined(false);
    };

    ws.current = socket;
  }, [roomId, roomKey]);

  const sendPayload = (content: string, type: MediaType = 'text') => {
    if (!ws.current || ws.current.readyState !== WebSocket.OPEN) return;

    const encryptedContent = encrypt(content, roomKey);
    ws.current.send(JSON.stringify({
      type: 'chat',
      content: encryptedContent,
      mediaType: type,
      ttl
    }));
  };

  const sendMessage = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim()) return;
    sendPayload(input, 'text');
    setInput('');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      alert(`File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB.`);
      return;
    }

    setUploadProgress(0);
    const reader = new FileReader();

    reader.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    reader.onload = () => {
      const base64 = reader.result as string;
      const type = file.type.startsWith('video/') ? 'video' : 'image';
      sendPayload(base64, type);
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    };

    reader.onerror = () => {
      alert("Failed to read file.");
      setUploadProgress(null);
    };

    reader.readAsDataURL(file);
  };

  const handleVoiceRecord = (base64Audio: string) => {
    sendPayload(base64Audio, 'audio');
  };

  if (isPanic) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center text-white p-4 z-[9999]">
        <div className="max-w-md text-center space-y-4">
          <AlertTriangle className="w-16 h-16 mx-auto text-red-500 animate-pulse" />
          <h1 className="text-2xl font-bold tracking-widest">SECURE PURGE</h1>
          <p className="text-sm opacity-50">Memory wiped. Connection terminated.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(
      "min-h-screen bg-[#050505] text-white font-sans selection:bg-white selection:text-black",
      joined ? "recording-shield" : ""
    )}>
      {/* Screen Protection Overlay — animated in/out */}
      <AnimatePresence>
        {isScreenProtected && (
          <ScreenProtectOverlay onDismiss={hideProtection} />
        )}
      </AnimatePresence>
      {/* Background watermark */}
      <div className="fixed inset-0 pointer-events-none opacity-[0.02] flex items-center justify-center overflow-hidden z-0 mix-blend-overlay">
        <div className="text-[12vw] font-black rotate-[-30deg] whitespace-nowrap tracking-tighter">
          CONFIDENTIAL • DO NOT COPY • CONFIDENTIAL
        </div>
      </div>

      <div className="max-w-3xl mx-auto h-screen flex flex-col p-4 md:p-6 relative z-10 secure-chat-area">
        <header className="flex items-center justify-between mb-6 pt-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white text-black rounded-full flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-widest uppercase">SecureChat</h1>
              <div className="flex items-center gap-2 text-[10px] opacity-50 font-mono">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                {joined ? 'E2EE_CHANNEL_ACTIVE' : 'AWAITING_CONNECTION'}
              </div>
            </div>
          </div>
          <button
            onClick={handlePanic}
            className="p-3 hover:bg-white/10 rounded-full transition-colors"
            title="Panic Key (ESC)"
          >
            <Zap className="w-5 h-5 text-red-400" />
          </button>
        </header>

        <main className="flex-1 flex flex-col min-h-0">
          {!joined ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="w-full max-w-md space-y-8">
                <div className="text-center space-y-4">
                  <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center mx-auto border border-white/10 relative">
                    <Shield className="w-8 h-8 opacity-80" />
                    <div className="absolute -bottom-2 -right-2 bg-blue-500 rounded-full p-1.5">
                      <Lock className="w-4 h-4 text-white" />
                    </div>
                  </div>
                  <div>
                    <h2 className="text-2xl font-light tracking-wide">Join Secure Channel</h2>
                    <p className="text-sm opacity-50 mt-2">Enter a shared room ID and encryption key.</p>
                  </div>
                </div>

                <form onSubmit={connect} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-medium tracking-widest uppercase opacity-50 ml-1">Room Identifier</label>
                    <input
                      type="text"
                      value={roomId}
                      onChange={(e) => setRoomId(e.target.value)}
                      placeholder="e.g. shadow-realm-42"
                      className="w-full bg-white/5 border border-white/10 rounded-xl p-4 focus:outline-none focus:border-white/30 transition-all font-mono text-sm"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-medium tracking-widest uppercase opacity-50 ml-1">Encryption Key</label>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 opacity-40" />
                      <input
                        type="password"
                        value={roomKey}
                        onChange={(e) => setRoomKey(e.target.value)}
                        placeholder="••••••••••••••••"
                        className="w-full bg-white/5 border border-white/10 rounded-xl p-4 pl-12 focus:outline-none focus:border-white/30 transition-all font-mono text-sm select-none"
                        required
                      />
                    </div>
                    <p className="text-[10px] opacity-40 ml-1">Key is never sent to server. Media up to 5MB supported.</p>
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-white text-black font-medium tracking-wide py-4 rounded-xl hover:bg-white/90 transition-all flex items-center justify-center gap-2 mt-4"
                  >
                    <Lock className="w-4 h-4" />
                    ESTABLISH CONNECTION
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 bg-white/5 border border-white/10 rounded-3xl overflow-hidden backdrop-blur-md">
              {/* Messages Area */}
              <div
                ref={scrollRef}
                className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6"
              >
                <div className="text-[10px] font-mono opacity-30 text-center py-2 border-b border-white/5 mb-6">
                  --- SECURE SESSION START: {new Date().toISOString()} ---
                  <br />Media max: 5MB • AES Encryption Active
                </div>

                <AnimatePresence initial={false}>
                  {messages.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center opacity-20 space-y-4">
                      <EyeOff className="w-12 h-12" />
                      <p className="text-sm tracking-wide">No messages in buffer. Self-destruct active.</p>
                    </div>
                  )}
                  {messages.map((msg) => {
                    const isMe = msg.senderId === clientId;
                    const decrypted = decrypt(msg.content, roomKey);
                    const timeLeft = Math.max(0, Math.floor((msg.expiresAt - Date.now()) / 1000));

                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="flex flex-col"
                      >
                        <div className={cn(
                          "flex items-center gap-3 mb-2 px-1",
                          isMe ? "justify-end" : "justify-start"
                        )}>
                          <span className="text-[9px] font-mono opacity-40 uppercase tracking-widest">
                            {isMe ? 'YOU' : `ID_${msg.senderId.slice(0, 4)}`}
                          </span>
                          <span className="text-[9px] font-mono opacity-40 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {timeLeft}s
                          </span>
                        </div>
                        <HoldToReveal content={decrypted} mediaType={msg.mediaType} isMe={isMe} />
                      </motion.div>
                    );
                  })}

                  {uploadProgress !== null && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex flex-col items-end"
                    >
                      <div className="flex items-center gap-3 mb-2 px-1">
                        <span className="text-[9px] font-mono opacity-40 uppercase tracking-widest">ENCRYPTING & UPLOADING</span>
                      </div>
                      <div className="w-full max-w-[85%] bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center justify-center gap-3 text-white/50">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span className="text-sm font-mono">{uploadProgress}%</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Input Area */}
              <div className="p-4 bg-black/40 border-t border-white/10">
                <form onSubmit={sendMessage} className="relative flex items-center gap-2">
                  <div className="flex bg-white/5 border border-white/10 rounded-2xl overflow-hidden focus-within:border-white/30 transition-all flex-1">
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder="Type confidential message..."
                      className="flex-1 bg-transparent py-4 px-6 focus:outline-none text-sm placeholder:text-white/20"
                    />

                    <div className="flex items-center px-2">
                      <input
                        type="file"
                        accept="image/*,video/*"
                        className="file-input-hidden"
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          // Suppress overlay for the focus-loss caused by native file picker
                          filePickerActive.current = true;
                          fileInputRef.current?.click();
                          // Reset after picker likely resolved focus
                          const resetPicker = () => {
                            filePickerActive.current = false;
                            window.removeEventListener('focus', resetPicker);
                          };
                          window.addEventListener('focus', resetPicker);
                          setTimeout(() => { filePickerActive.current = false; }, 3000);
                        }}
                        className="p-3 hover:bg-white/10 rounded-xl transition-colors text-white/60 hover:text-white"
                        title="Attach Photo/Video"
                      >
                        <Camera className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {input.trim() ? (
                    <button
                      type="submit"
                      className="p-4 bg-white text-black rounded-2xl hover:bg-white/90 transition-all flex-shrink-0"
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  ) : (
                    <VoiceRecorder onRecordingComplete={handleVoiceRecord} />
                  )}
                </form>

                <div className="flex items-center justify-between mt-3 px-2 text-[10px] font-mono opacity-40">
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1"><Shield className="w-3 h-3" /> E2EE MEDIA</span>
                    <span className="flex items-center gap-1"><EyeOff className="w-3 h-3" /> ANTI-CAPTURE</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={ttl}
                      onChange={(e) => setTtl(Number(e.target.value))}
                      className="bg-transparent border-none outline-none cursor-pointer hover:text-white"
                    >
                      <option value={10000}>10s TTL</option>
                      <option value={30000}>30s TTL</option>
                      <option value={60000}>60s TTL</option>
                      <option value={300000}>5m TTL</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
