"""FastAPI application for voice transcription."""

import asyncio
import json
import logging
import os
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

from .hardware import get_system_info
from .transcriber import TranscriptionService

logger = logging.getLogger(__name__)

# Global transcription service instance
_service: Optional[TranscriptionService] = None


def get_service() -> TranscriptionService:
    """Get the global transcription service, raising if not ready."""
    if _service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    if not _service.is_loaded:
        if _service.is_loading:
            raise HTTPException(status_code=503, detail="Model is loading, please wait")
        if _service.load_error:
            raise HTTPException(
                status_code=503,
                detail=f"Model failed to load: {_service.load_error}",
            )
        raise HTTPException(status_code=503, detail="Model not loaded")
    return _service


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan: load model on startup."""
    global _service

    model_size = os.environ.get("WHISPER_MODEL_SIZE")
    device = os.environ.get("WHISPER_DEVICE")
    compute_type = os.environ.get("WHISPER_COMPUTE_TYPE")
    language = os.environ.get("WHISPER_LANGUAGE")

    _service = TranscriptionService(
        model_size=model_size or None,
        device=device or None,
        compute_type=compute_type or None,
        language=language or None,
    )

    # Load model in background so the health endpoint is available immediately
    async def _load():
        await asyncio.to_thread(_service.load_model)

    asyncio.create_task(_load())
    logger.info("Whisper API starting, model loading in background...")

    yield

    logger.info("Whisper API shutting down")
    _service = None


app = FastAPI(
    title="CloudCode Whisper API",
    version="0.1.0",
    lifespan=lifespan,
)


@app.get("/health")
async def health():
    """Health check endpoint. Returns service status and model info."""
    if _service is None:
        return {
            "status": "initializing",
            "model": None,
            "system": get_system_info(),
        }

    model_info = _service.get_model_info()

    if _service.is_loading:
        status = "loading"
    elif _service.is_loaded:
        status = "ready"
    elif _service.load_error:
        status = "error"
    else:
        status = "initializing"

    return {
        "status": status,
        "model": model_info,
        "system": get_system_info(),
    }


@app.get("/model-info")
async def model_info():
    """Return current model configuration and status."""
    if _service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    return _service.get_model_info()


@app.post("/transcribe")
async def transcribe(
    file: UploadFile = File(...),
    language: Optional[str] = Form(None),
    task: str = Form("transcribe"),
):
    """Transcribe an uploaded audio file.

    Accepts any audio format supported by ffmpeg (wav, mp3, webm, ogg, etc.)

    Args:
        file: Audio file upload
        language: Language code (e.g., 'en', 'es'). None for auto-detect.
        task: 'transcribe' or 'translate' (translate to English)

    Returns:
        JSON with text, language, duration, segments, processing_time
    """
    service = get_service()

    if task not in ("transcribe", "translate"):
        raise HTTPException(
            status_code=400, detail="task must be 'transcribe' or 'translate'"
        )

    audio_data = await file.read()
    if not audio_data:
        raise HTTPException(status_code=400, detail="Empty audio file")

    try:
        result = await asyncio.to_thread(
            service.transcribe, audio_data, language=language, task=task
        )
        return result
    except Exception as e:
        logger.error("Transcription failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Transcription failed: {str(e)}")


@app.get("/transcribe/stream")
async def transcribe_stream():
    """SSE endpoint for streaming transcription.

    NOTE: This is a placeholder. In practice, audio would be sent via WebSocket
    or the POST endpoint would be used with SSE for segment-by-segment results.
    For the initial implementation, use the POST /transcribe endpoint.
    """
    raise HTTPException(
        status_code=501,
        detail="Streaming transcription not yet implemented. Use POST /transcribe.",
    )


@app.post("/transcribe/stream")
async def transcribe_stream_post(
    file: UploadFile = File(...),
    language: Optional[str] = Form(None),
    task: str = Form("transcribe"),
):
    """Transcribe audio with streaming SSE response (segment by segment).

    Returns Server-Sent Events with each segment as it's transcribed.
    """
    service = get_service()

    if task not in ("transcribe", "translate"):
        raise HTTPException(
            status_code=400, detail="task must be 'transcribe' or 'translate'"
        )

    audio_data = await file.read()
    if not audio_data:
        raise HTTPException(status_code=400, detail="Empty audio file")

    def _generate():
        try:
            for chunk in service.transcribe_streaming(
                audio_data, language=language, task=task
            ):
                yield f"data: {json.dumps(chunk)}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    # Wrap sync generator in async
    async def _async_generate():
        import asyncio

        for item in await asyncio.to_thread(lambda: list(_generate())):
            yield item

    return StreamingResponse(
        _async_generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    )
