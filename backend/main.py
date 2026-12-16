"""
FastAPI backend for Gemini Live Voice Chat
Handles WebSocket connections and proxies to Google's Gemini Live API
"""

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import asyncio
import httpx
import websockets
import json
import base64
from pathlib import Path
from typing import Literal, Optional
from uuid import uuid4
import logging
from pydantic import BaseModel
from config import settings
import chat_store

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

INSTRUCTION_FILE = Path(__file__).with_name("GEMINI_INSTRUCTIONS.md")


def load_system_instruction():
    """Combine the base prompt with the project-specific Markdown instructions."""
    instruction_parts = [settings.SYSTEM_INSTRUCTION.strip()]
    try:
        markdown_instructions = INSTRUCTION_FILE.read_text(encoding="utf-8").strip()
        if markdown_instructions:
            instruction_parts.append(markdown_instructions)
    except FileNotFoundError:
        logger.warning("Gemini instruction file not found: %s", INSTRUCTION_FILE)

    return "\n\n".join(instruction_parts)


chat_store.initialize_database()

app = FastAPI(title="Gemini Live API Server")

# CORS middleware for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def root():
    """Health check endpoint"""
    return {
        "status": "online",
        "service": "Gemini Live API Server",
        "model": settings.MODEL_NAME
    }


@app.get("/models")
async def get_models():
    """Get available models"""
    return {
        "models": settings.AVAILABLE_MODELS,
        "current": settings.MODEL_NAME
    }


@app.post("/set-model/{model_name}")
async def set_model(model_name: str):
    """Set the active model"""
    if model_name not in settings.AVAILABLE_MODELS:
        return {"error": "Model not supported", "available": settings.AVAILABLE_MODELS}
    
    settings.MODEL_NAME = model_name
    return {"success": True, "model": settings.MODEL_NAME}


class NewConversation(BaseModel):
    title: str = "New conversation"
    model: Optional[str] = None


class SavedMessage(BaseModel):
    role: Literal["user", "assistant"]
    text: str


class ConversationUpdate(BaseModel):
    messages: list[SavedMessage]
    model: Optional[str] = None


class TextResponseRequest(BaseModel):
    messages: list[SavedMessage]
    model: Optional[str] = None


@app.post("/text-response")
async def generate_text_response(payload: TextResponseRequest):
    """Stream a fast text-only answer without opening a Gemini Live audio session."""
    model_name = payload.model or settings.TEXT_MODEL_NAME
    if model_name not in settings.AVAILABLE_TEXT_MODELS:
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="Text model is not supported")

    conversation = payload.messages[-24:]
    if not conversation or conversation[-1].role != "user":
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="The latest conversation message must be from the user")

    context = "\n".join(
        f"{'User' if message.role == 'user' else 'Assistant'}: {message.text}"
        for message in conversation
    )
    request_body = {
        "model": model_name,
        "input": f"Continue this conversation and respond to its final user message.\n\n{context}",
        "system_instruction": f"{load_system_instruction()}\n\nRespond with text only. Do not generate or request audio.",
        "stream": True,
        "store": False,
    }

    async def stream_reply():
        endpoint = "https://generativelanguage.googleapis.com/v1beta/interactions"
        headers = {"x-goog-api-key": settings.GOOGLE_API_KEY}
        try:
            timeout = httpx.Timeout(connect=15.0, read=120.0, write=15.0, pool=15.0)
            async with httpx.AsyncClient(timeout=timeout) as client:
                async with client.stream("POST", endpoint, headers=headers, json=request_body) as response:
                    if response.status_code >= 400:
                        detail = (await response.aread()).decode("utf-8", errors="replace")
                        yield json.dumps({"error": detail}, ensure_ascii=False) + "\n"
                        return

                    async for line in response.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        event_data = line[5:].strip()
                        if not event_data or event_data == "[DONE]":
                            continue
                        try:
                            event = json.loads(event_data)
                        except json.JSONDecodeError:
                            continue

                        delta = event.get("delta", {})
                        if event.get("event_type") == "step.delta" and delta.get("type") == "text":
                            yield json.dumps({"text": delta.get("text", "")}, ensure_ascii=False) + "\n"
                        elif event.get("event_type") == "error":
                            yield json.dumps({"error": event.get("error", {}).get("message", "Text generation failed")}, ensure_ascii=False) + "\n"
        except Exception as error:
            logger.exception("Text-only generation failed")
            yield json.dumps({"error": str(error)}, ensure_ascii=False) + "\n"

    return StreamingResponse(stream_reply(), media_type="application/x-ndjson")


@app.get("/conversations")
async def list_conversations():
    return {"conversations": chat_store.list_conversations()}


@app.post("/conversations")
async def create_conversation(payload: NewConversation):
    title = payload.title.strip()[:80] or "New conversation"
    return chat_store.create_conversation(str(uuid4()), title, payload.model)


@app.get("/conversations/{conversation_id}")
async def get_conversation(conversation_id: str):
    conversation = chat_store.get_conversation(conversation_id)
    if conversation is None:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conversation


@app.put("/conversations/{conversation_id}/messages")
async def save_conversation_messages(conversation_id: str, payload: ConversationUpdate):
    messages = [message.model_dump() for message in payload.messages]
    if not chat_store.save_messages(conversation_id, messages, payload.model):
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"success": True}


@app.delete("/conversations/{conversation_id}")
async def remove_conversation(conversation_id: str):
    if not chat_store.delete_conversation(conversation_id):
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"success": True}


@app.websocket("/ws/gemini")
async def websocket_endpoint(websocket: WebSocket):
    """
    WebSocket endpoint that connects client to Gemini Live API
    Handles bidirectional streaming of audio and text
    """
    await websocket.accept()
    logger.info("Client connected")
    transcription_only = websocket.query_params.get("transcription_only", "false").lower() == "true"
    
    gemini_ws: Optional[websockets.WebSocketClientProtocol] = None
    
    try:
        # Connect to Gemini Live API
        gemini_uri = f"{settings.GEMINI_WS_URL}?key={settings.GOOGLE_API_KEY}"
        
        async with websockets.connect(
            gemini_uri,
            extra_headers={"Content-Type": "application/json"}
        ) as gemini_ws:
            logger.info(f"Connected to Gemini Live API: {settings.MODEL_NAME}")
            
            # Send initial setup message to Gemini
            system_instruction = load_system_instruction()
            if transcription_only:
                system_instruction += (
                    "\n\nTranscription bridge mode: listen to the user's speech and provide input transcription only. "
                    "Transcribe faithfully in the language spoken; for Bengali/Bangla, preserve Bengali script and do not translate. "
                    "Do not answer, acknowledge, summarize, or speak to the user. Stay silent after each utterance."
                )

            setup_message = {
                "setup": {
                    "model": f"models/{settings.MODEL_NAME}",
                    "generationConfig": {
                        "responseModalities": ["AUDIO"]
                    },
                    "systemInstruction": {
                        "parts": [
                            {
                                "text": system_instruction
                            }
                        ]
                    },
                    "inputAudioTranscription": {},
                    "outputAudioTranscription": {}
                }
            }
            
            await gemini_ws.send(json.dumps(setup_message))
            logger.info("Sent setup message to Gemini")
            
            # Wait for setup confirmation
            setup_response = await gemini_ws.recv()
            logger.info(f"Setup response: {setup_response}")
            
            # Create tasks for bidirectional communication
            async def forward_client_to_gemini():
                """Forward messages from client to Gemini API"""
                try:
                    audio_count = 0
                    while True:
                        # Receive from client (audio chunks or text)
                        client_message = await websocket.receive_text()
                        data = json.loads(client_message)
                        
                        # Format message for Gemini API
                        if data.get("type") == "audio":
                            audio_count += 1
                            if audio_count % 50 == 0:
                                logger.info(f"Sent {audio_count} audio chunks to Gemini")
                            
                            # Audio chunk from client
                            gemini_message = {
                                "realtimeInput": {
                                    "audio": {
                                        "data": data["data"],  # base64 encoded audio
                                        "mimeType": "audio/pcm;rate=16000"
                                    }
                                }
                            }
                        elif data.get("type") == "audio_end":
                            gemini_message = {"realtimeInput": {"audioStreamEnd": True}}
                        elif data.get("type") == "text":
                            logger.info(f"Received text from client: {data.get('text', '')}")
                            # Text input from client
                            gemini_message = {
                                "realtimeInput": {
                                    "text": data["text"]
                                }
                            }
                        else:
                            continue
                        
                        await gemini_ws.send(json.dumps(gemini_message))
                        
                except WebSocketDisconnect:
                    logger.info("Client disconnected")
                except Exception as e:
                    logger.error(f"Error forwarding to Gemini: {e}", exc_info=True)
            
            async def forward_gemini_to_client():
                """Forward responses from Gemini API to client"""
                try:
                    response_count = 0
                    while True:
                        # Receive from Gemini
                        gemini_response = await gemini_ws.recv()
                        response_data = json.loads(gemini_response)
                        
                        response_count += 1
                        logger.info(f"Response #{response_count} from Gemini: {list(response_data.keys())}")
                        
                        # Parse and forward to client
                        if "serverContent" in response_data:
                            server_content = response_data["serverContent"]
                            output_transcription = server_content.get("outputTranscription", {}).get("text", "")
                            logger.info(f"Server content keys: {list(server_content.keys())}")
                            
                            # Check for audio data
                            if "modelTurn" in server_content:
                                model_turn = server_content["modelTurn"]
                                
                                for part in model_turn.get("parts", []):
                                    # Audio response
                                    if "inlineData" in part:
                                        inline_data = part["inlineData"]
                                        if "audio" in inline_data.get("mimeType", ""):
                                            logger.info("Sending audio to client")
                                            await websocket.send_json({
                                                "type": "audio",
                                                "data": inline_data["data"]
                                            })
                                    
                                    # Text response (direct text)
                                    if "text" in part and not output_transcription:
                                        logger.info(f"AI text: {part['text']}")
                                        await websocket.send_json({
                                            "type": "text",
                                            "text": part["text"]
                                        })
                            
                            # Output transcription (AI speaking)
                            if output_transcription:
                                logger.info(f"AI transcript: {output_transcription}")
                                await websocket.send_json({
                                    "type": "text",
                                    "text": output_transcription
                                })
                            
                            # Input transcription (user speaking)
                            if "inputTranscription" in server_content:
                                text = server_content["inputTranscription"].get("text", "")
                                if text:
                                    logger.info(f"User transcript: {text}")
                                    await websocket.send_json({
                                        "type": "user_transcript",
                                        "text": text
                                    })
                            
                            # Turn complete
                            if server_content.get("turnComplete"):
                                logger.info("Turn complete")
                                await websocket.send_json({
                                    "type": "turn_complete"
                                })
                        
                        # Setup complete
                        elif "setupComplete" in response_data:
                            logger.info("Setup complete")
                        
                        # Handle tool calls if needed
                        elif "toolCall" in response_data:
                            logger.info("Tool call received")
                            await websocket.send_json({
                                "type": "tool_call",
                                "data": response_data["toolCall"]
                            })
                        
                except websockets.exceptions.ConnectionClosed:
                    logger.info("Gemini connection closed")
                except Exception as e:
                    logger.error(f"Error forwarding from Gemini: {e}", exc_info=True)
            
            # Run both tasks concurrently
            await asyncio.gather(
                forward_client_to_gemini(),
                forward_gemini_to_client()
            )
            
    except websockets.exceptions.WebSocketException as e:
        logger.error(f"WebSocket error: {e}")
        await websocket.send_json({
            "type": "error",
            "message": f"Connection error: {str(e)}"
        })
    except Exception as e:
        logger.error(f"Unexpected error: {e}")
        await websocket.send_json({
            "type": "error",
            "message": f"Server error: {str(e)}"
        })
    finally:
        if gemini_ws and not gemini_ws.closed:
            await gemini_ws.close()
        logger.info("Connection cleaned up")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
