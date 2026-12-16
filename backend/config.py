"""
Configuration settings for Gemini Live API
"""

import os
from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    """Application settings loaded from environment variables"""
    
    # Google API Configuration
    GOOGLE_API_KEY: str = os.getenv("GOOGLE_API_KEY", "")
    
    # Gemini Live Model Selection
    # Latest live audio models as of December 2026:
    # - gemini-4-live (Latest - bidirectional voice/video)
    # - gemini-3.8-live (24 FPS avatars, affective dialogue)
    # - gemini-live-2.5-flash-native-audio (Stable GA baseline)
    # - gemini-2.0-flash-exp (Experimental)
    # - gemini-1.5-flash (Older stable)
    # - gemini-1.5-pro (Older, most capable)
    MODEL_NAME: str = "gemini-4-live"

    # Fast text model used when the UI's text-only response mode is enabled.
    TEXT_MODEL_NAME: str = "gemini-3.8-flash"
    AVAILABLE_TEXT_MODELS: list = [
        "gemini-3.8-flash",
        "gemini-3.5-flash",
        "gemini-3.1-flash-lite",
        "gemini-3.5-flash-lite",
    ]
    
    # Available models for live audio ONLY (no text-only models)
    AVAILABLE_MODELS: list = [
        "gemini-4-live",                       # Latest - Live voice/video agent
        "gemini-3.8-live",                     # 24 FPS Live Avatar, affective dialogue
        "gemini-live-2.5-flash-native-audio",  # Stable GA baseline
        "gemini-2.0-flash-exp",                # Experimental
        "gemini-1.5-flash",                    # Older stable
        "gemini-1.5-pro"                       # Older, most capable
    ]
    
    # Gemini WebSocket URL
    GEMINI_WS_URL: str = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContent"
    
    # Voice Configuration
    # Available voices: Puck, Charon, Kore, Fenrir, Aoede, etc.
    # See: https://ai.google.dev/gemini-api/docs/models/gemini-v2#available-voices
    VOICE_NAME: str = "Puck"
    
    # System Instruction (AI personality/behavior)
    SYSTEM_INSTRUCTION: str = """You are a helpful, friendly AI assistant. 
You speak naturally and conversationally. Keep your responses concise and engaging.
You can discuss any topic the user is interested in."""
    
    # Audio Settings
    AUDIO_SAMPLE_RATE: int = 16000  # Input: 16 kHz PCM
    AUDIO_OUTPUT_RATE: int = 24000  # Output: 24 kHz
    
    # Server Configuration
    SERVER_HOST: str = "0.0.0.0"
    SERVER_PORT: int = 8000
    
    class Config:
        env_file = ".env"
        case_sensitive = True


# Global settings instance
settings = Settings()


def validate_settings():
    """Validate required settings"""
    if not settings.GOOGLE_API_KEY:
        raise ValueError(
            "GOOGLE_API_KEY not set. "
            "Get your API key from https://aistudio.google.com/app/apikey "
            "and set it in backend/.env file"
        )
    
    return True


# Validate on import
if __name__ != "__main__":
    try:
        validate_settings()
    except ValueError as e:
        print(f"⚠️  Configuration Warning: {e}")
