import time
import base64
import re
from pathlib import Path

import httpx

from settings import get_config, get_float_config


class TTSService:
    """
    Text-to-Speech service supporting multiple languages.
    Generates audio files and returns URLs for playback.
    """

    SUPPORTED_LANGUAGES = {
        "en": "English",
        "hi": "Hindi",
        "kn": "Kannada",
        "ta": "Tamil",
        "te": "Telugu",
        "ml": "Malayalam",
        "mr": "Marathi",
        "bn": "Bengali",
        "gu": "Gujarati",
        "pa": "Punjabi",
        "od": "Odia",
    }

    SARVAM_LANGUAGE_CODES = {
        "en": "en-IN",
        "hi": "hi-IN",
        "kn": "kn-IN",
        "ta": "ta-IN",
        "te": "te-IN",
        "ml": "ml-IN",
        "mr": "mr-IN",
        "bn": "bn-IN",
        "gu": "gu-IN",
        "pa": "pa-IN",
        "od": "od-IN",
    }

    SARVAM_TEXT_LIMIT = 2500

    def __init__(self):
        # Ensure audio directory exists
        self.audio_dir = Path(__file__).parent.parent / "static" / "audio"
        self.audio_dir.mkdir(parents=True, exist_ok=True)
        self.api_url = get_config("SARVAM_TTS_URL", "https://api.sarvam.ai/text-to-speech")
        self.api_key = (
            get_config("SARVAM_API_KEY")
            or get_config("SARVAM_API_SUBSCRIPTION_KEY")
        )
        self.model = get_config("SARVAM_TTS_MODEL", "bulbul:v3")
        self.speaker = get_config("SARVAM_TTS_SPEAKER", "shubh").lower()
        self.output_codec = get_config("SARVAM_TTS_CODEC", "mp3")
        self.pace = get_float_config("SARVAM_TTS_PACE", 1.0)
        self.temperature = get_float_config("SARVAM_TTS_TEMPERATURE", 0.6)

    async def generate_speech(
        self,
        text: str,
        language: str = "en"
    ) -> dict:
        """
        Generate speech audio from text.

        Args:
            text: Text to convert to speech
            language: Language code (en, hi, kn, ta, te, ml, mr, bn, gu, pa, od)

        Returns:
            dict with success status and audio_url
        """
        try:
            if not self.api_key:
                return {
                    "success": False,
                    "error": "Sarvam API key missing. Set SARVAM_API_KEY in the backend environment."
                }

            # Validate language
            if language not in self.SUPPORTED_LANGUAGES:
                language = "en"  # Default to English

            # Clean text
            clean_text = text.strip()
            if not clean_text:
                return {
                    "success": False,
                    "error": "Empty text provided"
                }

            # Generate unique filename
            timestamp = int(time.time() * 1000)
            filename = f"speech_{language}_{timestamp}.{self.output_codec}"
            filepath = self.audio_dir / filename

            audio_parts = []
            target_language_code = self.SARVAM_LANGUAGE_CODES[language]
            for chunk in self._chunk_text(clean_text):
                audio_parts.append(
                    await self._generate_sarvam_audio(
                        text=chunk,
                        target_language_code=target_language_code,
                    )
                )

            filepath.write_bytes(b"".join(audio_parts))

            # Return URL path (relative to static mount)
            audio_url = f"/static/audio/{filename}"

            return {
                "success": True,
                "audio_url": audio_url,
                "language": language,
                "filename": filename
            }

        except Exception as e:
            print(f"[TTS] Error generating speech: {e}")
            return {
                "success": False,
                "error": str(e)
            }

    async def _generate_sarvam_audio(self, text: str, target_language_code: str) -> bytes:
        payload = {
            "text": text,
            "target_language_code": target_language_code,
            "speaker": self.speaker,
            "model": self.model,
            "output_audio_codec": self.output_codec,
            "pace": self.pace,
            "temperature": self.temperature,
            "speech_sample_rate": 24000,
        }

        headers = {
            "api-subscription-key": self.api_key,
            "Content-Type": "application/json",
        }

        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(self.api_url, json=payload, headers=headers)

        if response.status_code >= 400:
            raise RuntimeError(f"Sarvam TTS failed ({response.status_code}): {response.text}")

        data = response.json()
        audios = data.get("audios") or []
        if not audios:
            raise RuntimeError("Sarvam TTS returned no audio.")

        return base64.b64decode(audios[0])

    def _chunk_text(self, text: str) -> list[str]:
        if len(text) <= self.SARVAM_TEXT_LIMIT:
            return [text]

        sentences = re.split(r"(?<=[.!?])\s+", text)
        chunks = []
        current = ""

        for sentence in sentences:
            if len(sentence) > self.SARVAM_TEXT_LIMIT:
                if current:
                    chunks.append(current.strip())
                    current = ""
                chunks.extend(
                    sentence[i:i + self.SARVAM_TEXT_LIMIT]
                    for i in range(0, len(sentence), self.SARVAM_TEXT_LIMIT)
                )
                continue

            next_chunk = f"{current} {sentence}".strip()
            if len(next_chunk) > self.SARVAM_TEXT_LIMIT:
                chunks.append(current.strip())
                current = sentence
            else:
                current = next_chunk

        if current:
            chunks.append(current.strip())

        return chunks

    def get_supported_languages(self) -> dict:
        """Return list of supported languages."""
        return self.SUPPORTED_LANGUAGES
