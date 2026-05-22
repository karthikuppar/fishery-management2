from settings import load_backend_env

load_backend_env()

from google.adk.agents import LlmAgent
from google.genai import types

from .model_callbacks import groq_rate_limit_callback, groq_safe_history_callback
from .prompt import ROOT_AGENT_PROMPT
from .tools import (

    # ===============================
    # CORE CRUD TOOLS
    # ===============================
    register_vessel,
    list_all_vessels,
    add_species,
    list_all_species,
    register_catch_batch,
    list_catch_batches,
    get_total_auctions,
    get_total_bids_for_auction,
    get_spoilage_prediction,
    get_high_risk_batches,
    auto_flag_high_risk_batches,
    get_temperature_logs,
    list_notifications,

    # ===============================
    # INTELLIGENCE LAYER
    # ===============================
    learn_optimal_risk_threshold,
    dynamic_auction_optimizer,
    simulate_future_spoilage,
    vessel_performance_trend_forecast,
    decision_recommendation_engine,
    auto_auction_pricing_advisor,
    temperature_anomaly_detector,
    vessel_efficiency_ranking,
    orchestrate_batch_decision,
)

from constants import (
    AGENT_DESCRIPTION,
    AGENT_MAX_OUTPUT_TOKENS,
    AGENT_MODEL,
    AGENT_NAME,
)


root_agent = LlmAgent(
    name=AGENT_NAME,
    model=AGENT_MODEL,
    description=AGENT_DESCRIPTION,
    instruction=ROOT_AGENT_PROMPT,
    generate_content_config=types.GenerateContentConfig(
        max_output_tokens=AGENT_MAX_OUTPUT_TOKENS,
        temperature=0.3,
    ),
    before_model_callback=groq_safe_history_callback,
    on_model_error_callback=groq_rate_limit_callback,
    tools=[

        # ===============================
        # CORE OPERATIONS
        # ===============================
        register_vessel,
        list_all_vessels,
        add_species,
        list_all_species,
        register_catch_batch,
        list_catch_batches,
        get_total_auctions,
        get_total_bids_for_auction,
        get_spoilage_prediction,
        get_high_risk_batches,
        auto_flag_high_risk_batches,
        get_temperature_logs,
        list_notifications,

        # ===============================
        # DECISION & ANALYTICS
        # ===============================
        learn_optimal_risk_threshold,
        dynamic_auction_optimizer,
        simulate_future_spoilage,
        vessel_performance_trend_forecast,
        decision_recommendation_engine,
        auto_auction_pricing_advisor,
        temperature_anomaly_detector,
        vessel_efficiency_ranking,
        orchestrate_batch_decision,
    ]
)
