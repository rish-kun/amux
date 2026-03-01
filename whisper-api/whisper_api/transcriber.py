"""Whisper transcription service wrapping faster-whisper."""

import io
import logging
import tempfile
import time
from pathlib import Path
from typing import AsyncGenerator, Optional

from faster_whisper import WhisperModel

from .hardware import detect_device_and_compute, select_model_size

logger = logging.getLogger(__name__)


class TranscriptionService:
    """Manages a WhisperModel instance and provides transcription methods."""

    def __init__(
        self,
        model_size: Optional[str] = None,
        device: Optional[str] = None,
        compute_type: Optional[str] = None,
        language: Optional[str] = None,
    ):
        self.model_size = model_size or select_model_size()

        if device and compute_type:
            self.device = device
            self.compute_type = compute_type
        else:
            self.device, self.compute_type = detect_device_and_compute()

        self.language = language  # None = auto-detect
        self.model: Optional[WhisperModel] = None
        self._loading = False
        self._loaded = False
        self._load_error: Optional[str] = None

    @property
    def is_loaded(self) -> bool:
        return self._loaded

    @property
    def is_loading(self) -> bool:
        return self._loading

    @property
    def load_error(self) -> Optional[str]:
        return self._load_error

    def load_model(self) -> None:
        """Load the whisper model. This may take time on first run (downloads model)."""
        if self._loaded:
            return

        self._loading = True
        self._load_error = None

        try:
            logger.info(
                "Loading whisper model '%s' on %s (%s)...",
                self.model_size,
                self.device,
                self.compute_type,
            )
            start = time.time()
            self.model = WhisperModel(
                self.model_size,
                device=self.device,
                compute_type=self.compute_type,
            )
            elapsed = time.time() - start
            logger.info("Model loaded in %.1fs", elapsed)
            self._loaded = True
        except Exception as e:
            self._load_error = str(e)
            logger.error("Failed to load model: %s", e)
            raise
        finally:
            self._loading = False

    def transcribe(
        self,
        audio_data: bytes,
        language: Optional[str] = None,
        task: str = "transcribe",
    ) -> dict:
        """Transcribe audio data and return the full result.

        Args:
            audio_data: Raw audio file bytes (wav, mp3, webm, etc.)
            language: Override language (None = auto-detect or use default)
            task: 'transcribe' or 'translate' (translate to English)

        Returns:
            dict with 'text', 'language', 'duration', 'segments'
        """
        if not self._loaded or self.model is None:
            raise RuntimeError("Model not loaded. Call load_model() first.")

        lang = language or self.language

        # Write to temp file since faster-whisper needs a file path or file-like
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
            tmp.write(audio_data)
            tmp.flush()

            start = time.time()
            segments_gen, info = self.model.transcribe(
                tmp.name,
                language=lang,
                task=task,
                beam_size=5,
                vad_filter=True,
                vad_parameters=dict(
                    min_silence_duration_ms=500,
                    speech_pad_ms=200,
                ),
            )

            segments = []
            full_text_parts = []
            for segment in segments_gen:
                segments.append(
                    {
                        "start": round(segment.start, 2),
                        "end": round(segment.end, 2),
                        "text": segment.text.strip(),
                    }
                )
                full_text_parts.append(segment.text.strip())

            elapsed = time.time() - start

        return {
            "text": " ".join(full_text_parts),
            "language": info.language,
            "language_probability": round(info.language_probability, 3),
            "duration": round(info.duration, 2),
            "processing_time": round(elapsed, 2),
            "segments": segments,
        }

    def transcribe_streaming(
        self,
        audio_data: bytes,
        language: Optional[str] = None,
        task: str = "transcribe",
    ):
        """Transcribe audio and yield segments one at a time (for SSE streaming).

        Yields dicts with 'start', 'end', 'text' for each segment.
        """
        if not self._loaded or self.model is None:
            raise RuntimeError("Model not loaded. Call load_model() first.")

        lang = language or self.language

        with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
            tmp.write(audio_data)
            tmp.flush()

            segments_gen, info = self.model.transcribe(
                tmp.name,
                language=lang,
                task=task,
                beam_size=5,
                vad_filter=True,
            )

            # Yield metadata first
            yield {
                "type": "metadata",
                "language": info.language,
                "language_probability": round(info.language_probability, 3),
                "duration": round(info.duration, 2),
            }

            for segment in segments_gen:
                yield {
                    "type": "segment",
                    "start": round(segment.start, 2),
                    "end": round(segment.end, 2),
                    "text": segment.text.strip(),
                }

            yield {"type": "done"}

    def get_model_info(self) -> dict:
        """Return info about the currently loaded model."""
        return {
            "model_size": self.model_size,
            "device": self.device,
            "compute_type": self.compute_type,
            "language": self.language,
            "is_loaded": self._loaded,
            "is_loading": self._loading,
            "load_error": self._load_error,
        }
