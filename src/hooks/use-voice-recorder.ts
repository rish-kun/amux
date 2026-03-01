import { useState, useRef, useCallback, useEffect } from 'react';

export interface UseVoiceRecorderOptions {
  /** Audio MIME type — defaults to webm/opus, falls back to wav */
  mimeType?: string;
  /** Interval in ms to collect audio data chunks (default 250ms) */
  timeslice?: number;
}

export interface UseVoiceRecorderReturn {
  /** Whether the browser supports MediaRecorder */
  isSupported: boolean;
  /** Whether we're currently recording */
  isRecording: boolean;
  /** Current audio level (0-1) for visualisation */
  audioLevel: number;
  /** Duration of the current recording in seconds */
  duration: number;
  /** Start recording — requests mic permission if needed */
  startRecording: () => Promise<void>;
  /** Stop recording — returns the Blob */
  stopRecording: () => Promise<Blob | null>;
  /** Cancel recording without returning data */
  cancelRecording: () => void;
  /** Error if permission denied or other failure */
  error: string | null;
}

function getSupportedMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
    'audio/wav',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  // Fallback — let the browser decide
  return '';
}

export function useVoiceRecorder(
  options: UseVoiceRecorderOptions = {},
): UseVoiceRecorderReturn {
  const { timeslice = 250 } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number>(0);
  const durationTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resolveStopRef = useRef<((blob: Blob | null) => void) | null>(null);
  const mimeTypeRef = useRef<string>('');

  const isSupported =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices !== 'undefined' &&
    typeof MediaRecorder !== 'undefined';

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelAnimationFrame(animFrameRef.current);
      if (durationTimerRef.current) clearInterval(durationTimerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Analyse audio levels for visualisation
  const startLevelMonitoring = useCallback((stream: MediaStream) => {
    const audioCtx = new AudioContext();
    audioCtxRef.current = audioCtx;
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;
    source.connect(analyser);
    analyserRef.current = analyser;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      analyser.getByteFrequencyData(dataArray);
      // RMS-like average
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i] * dataArray[i];
      }
      const rms = Math.sqrt(sum / dataArray.length) / 255;
      setAudioLevel(rms);
      animFrameRef.current = requestAnimationFrame(tick);
    };
    tick();
  }, []);

  const stopLevelMonitoring = useCallback(() => {
    cancelAnimationFrame(animFrameRef.current);
    setAudioLevel(0);
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  }, []);

  const startRecording = useCallback(async () => {
    if (!isSupported) {
      setError('Voice recording is not supported in this browser');
      return;
    }

    setError(null);
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 16000,
        },
      });
      streamRef.current = stream;

      const mimeType = options.mimeType ?? getSupportedMimeType();
      mimeTypeRef.current = mimeType;

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: mimeTypeRef.current || 'audio/webm',
        });
        chunksRef.current = [];
        if (resolveStopRef.current) {
          resolveStopRef.current(blob);
          resolveStopRef.current = null;
        }
      };

      recorder.onerror = () => {
        setError('Recording error occurred');
        setIsRecording(false);
        stopLevelMonitoring();
        if (durationTimerRef.current) clearInterval(durationTimerRef.current);
        if (resolveStopRef.current) {
          resolveStopRef.current(null);
          resolveStopRef.current = null;
        }
      };

      recorder.start(timeslice);
      setIsRecording(true);
      setDuration(0);

      // Duration timer
      const startTime = Date.now();
      durationTimerRef.current = setInterval(() => {
        setDuration((Date.now() - startTime) / 1000);
      }, 100);

      // Audio level visualisation
      startLevelMonitoring(stream);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Microphone access denied';
      if (msg.includes('NotAllowedError') || msg.includes('Permission denied')) {
        setError('Microphone permission denied. Please allow microphone access.');
      } else {
        setError(`Failed to start recording: ${msg}`);
      }
    }
  }, [isSupported, options.mimeType, timeslice, startLevelMonitoring, stopLevelMonitoring]);

  const stopRecording = useCallback((): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        resolve(null);
        return;
      }

      resolveStopRef.current = resolve;

      // Stop timers and level monitoring
      if (durationTimerRef.current) {
        clearInterval(durationTimerRef.current);
        durationTimerRef.current = null;
      }
      stopLevelMonitoring();

      recorder.stop();
      setIsRecording(false);

      // Release microphone
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    });
  }, [stopLevelMonitoring]);

  const cancelRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      // Remove onstop handler to prevent returning data
      recorder.onstop = null;
      recorder.stop();
    }

    chunksRef.current = [];
    setIsRecording(false);
    setDuration(0);

    if (durationTimerRef.current) {
      clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    stopLevelMonitoring();

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (resolveStopRef.current) {
      resolveStopRef.current(null);
      resolveStopRef.current = null;
    }
  }, [stopLevelMonitoring]);

  return {
    isSupported,
    isRecording,
    audioLevel,
    duration,
    startRecording,
    stopRecording,
    cancelRecording,
    error,
  };
}
