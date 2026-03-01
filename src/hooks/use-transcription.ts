import { useState, useCallback, useRef } from 'react';
import { voiceServiceStatus } from '@/lib/commands';
import type { VoiceServiceStatus, TranscriptionResult } from '@/lib/types';

const WHISPER_API_BASE = 'http://127.0.0.1:9876';

export type TranscriptionState = 'idle' | 'transcribing' | 'done' | 'error';

export interface UseTranscriptionReturn {
  /** Current transcription state */
  state: TranscriptionState;
  /** The transcribed text */
  text: string;
  /** Error message if transcription failed */
  error: string | null;
  /** Transcribe an audio blob */
  transcribe: (audioBlob: Blob) => Promise<string | null>;
  /** Check if the whisper service is ready */
  checkServiceReady: () => Promise<boolean>;
  /** Last known service status */
  serviceStatus: VoiceServiceStatus | null;
  /** Reset the transcription state back to idle */
  reset: () => void;
}

export function useTranscription(): UseTranscriptionReturn {
  const [state, setState] = useState<TranscriptionState>('idle');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [serviceStatus, setServiceStatus] = useState<VoiceServiceStatus | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const checkServiceReady = useCallback(async (): Promise<boolean> => {
    try {
      const status = await voiceServiceStatus();
      setServiceStatus(status);
      return status.running && status.status === 'ready';
    } catch {
      setServiceStatus(null);
      return false;
    }
  }, []);

  const transcribe = useCallback(async (audioBlob: Blob): Promise<string | null> => {
    setState('transcribing');
    setError(null);
    setText('');

    // Cancel any existing request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const formData = new FormData();
      // Determine file extension from mime type
      const ext = audioBlob.type.includes('webm') ? 'webm'
        : audioBlob.type.includes('ogg') ? 'ogg'
        : audioBlob.type.includes('mp4') ? 'mp4'
        : 'wav';
      formData.append('file', audioBlob, `recording.${ext}`);

      const response = await fetch(`${WHISPER_API_BASE}/transcribe`, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => 'Unknown error');
        throw new Error(`Transcription failed (${response.status}): ${errText}`);
      }

      const result: TranscriptionResult = await response.json();
      const transcribedText = result.text.trim();
      setText(transcribedText);
      setState('done');
      return transcribedText;
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setState('idle');
        return null;
      }
      const msg = err instanceof Error ? err.message : 'Transcription failed';
      setError(msg);
      setState('error');
      return null;
    } finally {
      abortControllerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    setState('idle');
    setText('');
    setError(null);
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  return {
    state,
    text,
    error,
    transcribe,
    checkServiceReady,
    serviceStatus,
    reset,
  };
}
