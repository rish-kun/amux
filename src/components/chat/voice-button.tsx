import { useState, useCallback, useEffect, useRef } from 'react';
import { Mic, MicOff, Square, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useVoiceRecorder } from '@/hooks/use-voice-recorder';
import { useTranscription } from '@/hooks/use-transcription';
import { cn } from '@/lib/utils';

interface VoiceButtonProps {
  /** Called when transcription produces text — caller should insert into input */
  onTranscription: (text: string) => void;
  /** Whether the chat input is currently disabled */
  disabled?: boolean;
  /** Optional className for the container */
  className?: string;
}

/**
 * Audio level visualisation ring around the mic button.
 * Uses CSS box-shadow for a pulsing glow effect proportional to audio level.
 */
function AudioLevelRing({
  level,
  isRecording,
}: {
  level: number;
  isRecording: boolean;
}) {
  if (!isRecording) return null;

  // Scale level to a visible glow size (0 → 0px, 1 → 12px)
  const glowSize = Math.round(level * 12);
  const opacity = 0.3 + level * 0.5;

  return (
    <div
      className="absolute inset-0 rounded-full pointer-events-none transition-all duration-75"
      style={{
        boxShadow: `0 0 ${glowSize}px ${Math.round(glowSize * 0.6)}px rgba(239, 68, 68, ${opacity})`,
      }}
    />
  );
}

/**
 * Recording duration display.
 */
function RecordingDuration({ seconds }: { seconds: number }) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return (
    <span className="text-xs text-destructive font-mono tabular-nums">
      {mins}:{secs.toString().padStart(2, '0')}
    </span>
  );
}

export function VoiceButton({
  onTranscription,
  disabled = false,
  className,
}: VoiceButtonProps) {
  const {
    isSupported,
    isRecording,
    audioLevel,
    duration,
    startRecording,
    stopRecording,
    cancelRecording,
    error: recorderError,
  } = useVoiceRecorder();

  const {
    state: transcriptionState,
    error: transcriptionError,
    transcribe,
    checkServiceReady,
    serviceStatus: _serviceStatus,
    reset: resetTranscription,
  } = useTranscription();

  const [serviceReady, setServiceReady] = useState<boolean | null>(null);
  const checkIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Check service status on mount and periodically
  useEffect(() => {
    const check = async () => {
      const ready = await checkServiceReady();
      setServiceReady(ready);
    };
    check();

    // Re-check every 10 seconds
    checkIntervalRef.current = setInterval(check, 10_000);
    return () => {
      if (checkIntervalRef.current) clearInterval(checkIntervalRef.current);
    };
  }, [checkServiceReady]);

  const handleClick = useCallback(async () => {
    if (disabled) return;

    if (isRecording) {
      // Stop recording and transcribe
      const blob = await stopRecording();
      if (blob && blob.size > 0) {
        const text = await transcribe(blob);
        if (text) {
          onTranscription(text);
        }
      }
    } else {
      // Check service before recording
      if (!serviceReady) {
        const ready = await checkServiceReady();
        setServiceReady(ready);
        if (!ready) return;
      }
      resetTranscription();
      await startRecording();
    }
  }, [
    disabled,
    isRecording,
    serviceReady,
    stopRecording,
    startRecording,
    transcribe,
    onTranscription,
    checkServiceReady,
    resetTranscription,
  ]);

  const handleCancel = useCallback(() => {
    cancelRecording();
    resetTranscription();
  }, [cancelRecording, resetTranscription]);

  // Keyboard shortcut: Ctrl+Shift+V
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'V') {
        e.preventDefault();
        handleClick();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleClick]);

  // Don't render if MediaRecorder not supported
  if (!isSupported) return null;

  const error = recorderError || transcriptionError;
  const isTranscribing = transcriptionState === 'transcribing';
  const isProcessing = isTranscribing;

  // Determine tooltip text
  const tooltipText = error
    ? error
    : !serviceReady && serviceReady !== null
      ? 'Voice service not running. Start it in Settings > Agents.'
      : isRecording
        ? 'Click to stop recording'
        : isProcessing
          ? 'Transcribing...'
          : 'Voice input (Ctrl+Shift+V)';

  // Determine icon
  const icon = isProcessing ? (
    <Loader2 className="size-4 animate-spin" />
  ) : isRecording ? (
    <Square className="size-3.5" />
  ) : serviceReady === false ? (
    <MicOff className="size-4" />
  ) : error ? (
    <AlertCircle className="size-4" />
  ) : (
    <Mic className="size-4" />
  );

  return (
    <TooltipProvider>
      <div className={cn('flex items-center gap-1.5', className)}>
        {/* Recording duration */}
        {isRecording && <RecordingDuration seconds={duration} />}

        {/* Main button */}
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="relative">
              <AudioLevelRing level={audioLevel} isRecording={isRecording} />
              <Button
                type="button"
                size="icon"
                variant={isRecording ? 'destructive' : error ? 'destructive' : 'ghost'}
                onClick={handleClick}
                disabled={disabled || isProcessing || (serviceReady === false && !isRecording)}
                className={cn(
                  'rounded-full size-9 relative z-10',
                  isRecording && 'bg-destructive text-destructive-foreground',
                )}
                aria-label={isRecording ? 'Stop recording' : 'Start voice input'}
              >
                {icon}
              </Button>
            </div>
          </TooltipTrigger>
          <TooltipContent side="top">
            <p className="text-xs max-w-[200px]">{tooltipText}</p>
          </TooltipContent>
        </Tooltip>

        {/* Cancel button (only during recording) */}
        {isRecording && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={handleCancel}
            className="rounded-full size-7 text-muted-foreground"
            aria-label="Cancel recording"
          >
            <MicOff className="size-3.5" />
          </Button>
        )}
      </div>
    </TooltipProvider>
  );
}
