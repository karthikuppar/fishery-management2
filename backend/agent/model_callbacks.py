import json
import re
from typing import Any

from google.adk.models.llm_response import LlmResponse
from google.adk.models.llm_request import LlmRequest
from google.genai import types

from constants import AGENT_MAX_HISTORY_CHARS, AGENT_MAX_HISTORY_MESSAGES


RATE_LIMIT_RETRY_PATTERN = re.compile(r"try again in ([\d.]+)s", re.IGNORECASE)


def _json_safe(value: Any) -> str:
    try:
        return json.dumps(value, default=str, ensure_ascii=False)
    except TypeError:
        return str(value)


def _part_text(part: types.Part) -> str | None:
    text = getattr(part, "text", None)
    if text:
        return text

    function_call = getattr(part, "function_call", None)
    if function_call:
        name = getattr(function_call, "name", "tool")
        args = getattr(function_call, "args", None)
        return f"Tool requested: {name} with args {_json_safe(args)}"

    function_response = getattr(part, "function_response", None)
    if function_response:
        name = getattr(function_response, "name", "tool")
        response = getattr(function_response, "response", None)
        return f"Tool result from {name}: {_json_safe(response)}"

    return None


def _content_text_length(content: types.Content) -> int:
    return sum(len(getattr(part, "text", "") or "") for part in content.parts or [])


def _trim_contents(contents: list[types.Content]) -> list[types.Content]:
    recent_contents = contents[-AGENT_MAX_HISTORY_MESSAGES:]
    trimmed_contents = []
    remaining_chars = AGENT_MAX_HISTORY_CHARS

    for content in reversed(recent_contents):
        content_length = _content_text_length(content)
        if content_length <= remaining_chars:
            trimmed_contents.append(content)
            remaining_chars -= content_length
            continue

        if remaining_chars <= 0:
            break

        trimmed_parts = []
        for part in reversed(content.parts or []):
            text = getattr(part, "text", None)
            if not text:
                continue

            if len(text) > remaining_chars:
                text = text[-remaining_chars:]

            trimmed_parts.append(types.Part.from_text(text=text))
            remaining_chars -= len(text)

            if remaining_chars <= 0:
                break

        if trimmed_parts:
            trimmed_contents.append(
                types.Content(role=content.role, parts=list(reversed(trimmed_parts)))
            )
        break

    return list(reversed(trimmed_contents))


async def groq_safe_history_callback(callback_context=None, llm_request: LlmRequest | None = None):
    """
    Groq's OpenAI-compatible API requires role=tool messages to have
    tool_call_id. ADK stores tool events as Gemini function_call /
    function_response parts, and some ADK+LiteLLM versions replay that history
    to Groq as tool messages without tool_call_id.

    Convert prior tool events to plain text before the provider adapter sees
    them. Tool calling still works for the current model response, and the next
    model turn still sees the tool result as readable context.
    """
    if llm_request is None:
        return None

    normalized_contents = []

    for content in llm_request.contents or []:
        text_parts = []
        for part in content.parts or []:
            text = _part_text(part)
            if text:
                text_parts.append(types.Part.from_text(text=text))

        if text_parts:
            normalized_contents.append(
                types.Content(role=content.role, parts=text_parts)
            )

    llm_request.contents = _trim_contents(normalized_contents)
    return None


async def groq_rate_limit_callback(callback_context, llm_request: LlmRequest, error: Exception):
    """
    Keep transient provider quota errors from surfacing as a backend traceback.

    This does not hide the limit; it gives the UI a normal assistant message
    and the reduced token/history settings make the next request much smaller.
    """
    error_text = str(error)
    if "rate_limit" not in error_text.lower() and "429" not in error_text:
        return None

    retry_match = RATE_LIMIT_RETRY_PATTERN.search(error_text)
    retry_text = (
        f" Please try again in about {retry_match.group(1)} seconds."
        if retry_match
        else " Please try again in a few seconds."
    )

    return LlmResponse(
        content=types.Content(
            role="model",
            parts=[
                types.Part.from_text(
                    text=(
                        "The model provider's token-per-minute limit was reached."
                        f"{retry_text}"
                    )
                )
            ],
        ),
        turnComplete=True,
    )
