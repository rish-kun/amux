"""Hardware detection and model auto-selection for whisper transcription."""

import platform
import psutil
import logging

logger = logging.getLogger(__name__)


def detect_device_and_compute() -> tuple[str, str]:
    """Detect the best device and compute type for whisper.

    Returns:
        (device, compute_type) tuple.
        - CUDA GPU -> ("cuda", "float16")
        - CPU -> ("cpu", "int8")
    """
    # Try CUDA
    try:
        import torch

        if torch.cuda.is_available():
            logger.info("CUDA GPU detected")
            return ("cuda", "float16")
    except ImportError:
        pass

    logger.info("Using CPU with int8 quantization")
    return ("cpu", "int8")


def select_model_size() -> str:
    """Auto-select whisper model size based on available system resources.

    Model selection:
        - <= 4GB RAM: tiny
        - 4-8GB: base
        - 8-16GB: small
        - 16GB+: medium
        - 16GB+ with GPU: large-v3
    """
    total_ram_gb = psutil.virtual_memory().total / (1024**3)
    has_gpu = False

    try:
        import torch

        has_gpu = torch.cuda.is_available()
    except ImportError:
        pass

    if total_ram_gb <= 4:
        model = "tiny"
    elif total_ram_gb <= 8:
        model = "base"
    elif total_ram_gb <= 16:
        model = "small"
    elif has_gpu:
        model = "large-v3"
    else:
        model = "medium"

    logger.info(
        "Auto-selected model '%s' (RAM: %.1fGB, GPU: %s)",
        model,
        total_ram_gb,
        has_gpu,
    )
    return model


def get_system_info() -> dict:
    """Return system hardware info for diagnostics."""
    total_ram_gb = psutil.virtual_memory().total / (1024**3)
    available_ram_gb = psutil.virtual_memory().available / (1024**3)

    info = {
        "platform": platform.system(),
        "architecture": platform.machine(),
        "python_version": platform.python_version(),
        "total_ram_gb": round(total_ram_gb, 1),
        "available_ram_gb": round(available_ram_gb, 1),
        "cpu_count": psutil.cpu_count(logical=True),
        "gpu_available": False,
        "gpu_name": None,
    }

    try:
        import torch

        if torch.cuda.is_available():
            info["gpu_available"] = True
            info["gpu_name"] = torch.cuda.get_device_name(0)
    except ImportError:
        pass

    return info
