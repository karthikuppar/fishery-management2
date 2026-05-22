from settings import get_config


# Agent details
AGENT_NAME = get_config("AGENT_NAME", "agent")
AGENT_DESCRIPTION = get_config(
    "AGENT_DESCRIPTION",
    "An AgenicAI based online app for maintaining a log of servicing done till date for customer vehicles with details and generating reminders for upcoming or any pending service."
)
AGENT_MODEL = get_config("AGENT_MODEL", "gemini-2.5-flash")
AGENT_MAX_OUTPUT_TOKENS = int(get_config("AGENT_MAX_OUTPUT_TOKENS", "1024"))
AGENT_MAX_HISTORY_MESSAGES = int(get_config("AGENT_MAX_HISTORY_MESSAGES", "8"))
AGENT_MAX_HISTORY_CHARS = int(get_config("AGENT_MAX_HISTORY_CHARS", "12000"))

# DB Details
DB_NAME = get_config("DB_NAME", "fishes.db")
TABLE_NAME = get_config("TABLE_NAME", "fish")
PG_USER = get_config("PG_USER", "postgres")
PG_PASSWORD = get_config("PG_PASSWORD", "1234567890")
PG_DB = get_config("PG_DB", "fishery management")
PG_HOST = get_config("PG_HOST", "localhost")
PG_PORT = int(get_config("PG_PORT", "5432"))
