"""Structured Logging Configuration for AMOGHA Digital Twin.

Configures dual-channel logging:
  1. Console stdout stream with colored/readable formatting.
  2. Persistent rotating log file in ``logs/amogha.log`` for operational audit.

Developer: Sundara Raaman KS (2648546)
"""

from __future__ import annotations

import logging
import os
import sys
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Optional


# Default logs directory
LOGS_DIR = Path("logs")
LOG_FILE = LOGS_DIR / "amogha.log"

_is_configured = False


def setup_logging(
    log_level: int = logging.INFO,
    log_file: Optional[Path] = None,
    max_bytes: int = 5 * 1024 * 1024,  # 5 MB
    backup_count: int = 3,
) -> None:
    """Initialize root logger with console and rotating file handlers."""
    global _is_configured
    if _is_configured:
        return

    target_file = log_file or LOG_FILE
    target_file.parent.mkdir(parents=True, exist_ok=True)

    # Formatters
    file_format = logging.Formatter(
        "[%(asctime)s] [%(levelname)s] [%(name)s:%(lineno)d]: %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    console_format = logging.Formatter(
        "[%(asctime)s] %(levelname)-7s [%(name)s] %(message)s",
        datefmt="%H:%M:%S",
    )

    root_logger = logging.getLogger("amogha")
    root_logger.setLevel(log_level)

    # Console Handler
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setLevel(log_level)
    console_handler.setFormatter(console_format)
    root_logger.addHandler(console_handler)

    # File Handler
    file_handler = RotatingFileHandler(
        target_file,
        maxBytes=max_bytes,
        backupCount=backup_count,
        encoding="utf-8",
    )
    file_handler.setLevel(log_level)
    file_handler.setFormatter(file_format)
    root_logger.addHandler(file_handler)

    _is_configured = True
    root_logger.info("AMOGHA logging initialized. Log file: %s", target_file)


def get_logger(name: str) -> logging.Logger:
    """Retrieve a namespaced child logger under 'amogha'."""
    if not _is_configured:
        setup_logging()
    return logging.getLogger(f"amogha.{name}")
