# Feature Specifications

## Real-Time Voice Chat
**Status:** ✅ Complete
**Description:** Bidirectional voice conversation with Gemini AI
**Implementation:** 
- Microphone captures audio at 16kHz PCM
- Audio converted to base64 and sent via WebSocket
- AI responds with 24kHz PCM audio
- Audio decoded and played through speakers
**Files Involved:** 
- `frontend/src/App.jsx` - Audio capture/playback logic
- `backend/main.py` - WebSocket message handling
**Usage:** Click "Start Conversation" and speak into microphone
**Dependencies:** Web Audio API, MediaStream API

---

## Text Input Alternative
**Status:** ✅ Complete
**Description:** Type messages instead of speaking
**Implementation:** 
- Text input field when connected
- Sends as `realtimeInput.text` to Gemini
- AI responds with both audio and text
**Files Involved:** `frontend/src/App.jsx`
**Usage:** Type in input box and press Enter or click Send
**Dependencies:** WebSocket connection

---

## Live Transcript Display
**Status:** ✅ Complete
**Description:** Real-time display of conversation with auto-scroll
**Implementation:**
- Displays both user and AI messages
- Combines streaming chunks into single messages
- Auto-scrolls to show latest message
- Distinguishes speakers with icons (👤/🤖)
**Files Involved:** 
- `frontend/src/App.jsx` - Transcript state management
- `frontend/src/App.css` - Message styling
**Usage:** Automatic - messages appear as conversation happens
**Dependencies:** React state, useRef hook

---

## Model Selection
**Status:** ✅ Complete
**Description:** Choose between different Gemini Live models
**Implementation:**
- Dropdown with 6 live-capable models
- Backend endpoint to change model
- Disabled when connected (must disconnect first)
**Files Involved:**
- `frontend/src/App.jsx` - Model selector UI
- `backend/main.py` - Model change endpoint
- `backend/config.py` - Available models list
**Usage:** Select model from dropdown before starting conversation
**Available Models:**
- gemini-4-live (Latest)
- gemini-3.8-live (24 FPS avatars)
- gemini-live-2.5-flash-native-audio (Stable)
- gemini-2.0-flash-exp (Experimental)
- gemini-1.5-flash (Older stable)
- gemini-1.5-pro (Most capable)

---

## Connection Status Indicator
**Status:** ✅ Complete
**Description:** Visual indicator of connection state
**Implementation:**
- Animated pulse indicator (red/green)
- Status text (Connected/Disconnected)
- Recording indicator when mic is active
**Files Involved:**
- `frontend/src/App.jsx` - Status state
- `frontend/src/App.css` - Animations
**Usage:** Automatic - shows current state
**Visual States:**
- 🔴 Red pulse: Disconnected
- 🟢 Green pulse: Connected
- 🔴 "Recording": Microphone active

---

## Responsive UI
**Status:** ✅ Complete
**Description:** Adapts to different screen sizes
**Implementation:**
- Flexbox layouts
- Mobile-friendly breakpoints
- Compact design for small screens
**Files Involved:** `frontend/src/App.css`
**Usage:** Automatic - responds to screen size
**Breakpoint:** 768px for mobile layout

---

## Audio Transcription (Both Directions)
**Status:** ✅ Complete
**Description:** Shows text version of spoken words
**Implementation:**
- Backend sends `outputTranscription` for AI speech
- Backend sends `inputTranscription` for user speech
- Frontend displays both in transcript
**Files Involved:**
- `backend/main.py` - Transcription parsing
- `frontend/src/App.jsx` - Transcript rendering
**Usage:** Automatic when `outputAudioTranscription` enabled in setup

---

## Features To Implement

## Voice Selection
**Status:** 📋 Planned
**Description:** Choose AI voice personality
**Implementation:** Research correct API format for voice config
**Notes:** `speechConfig` parameter not accepted - needs investigation

## Audio Visualization
**Status:** 📋 Planned
**Description:** Visual waveform of audio input/output
**Implementation:** Use AudioContext.analyser for frequency data

## Conversation History Export
**Status:** 📋 Planned
**Description:** Download conversation as text file
**Implementation:** Convert transcript to .txt or .json

## Interrupt/Stop Speaking
**Status:** 📋 Planned
**Description:** Button to stop AI mid-response
**Implementation:** Send interrupt message to Gemini API

## Multi-Language Support
**Status:** 📋 Planned
**Description:** UI in multiple languages
**Implementation:** i18n library for translations

## Conversation Sessions
**Status:** 📋 Planned
**Description:** Save and load multiple conversations
**Implementation:** LocalStorage or backend database

---

*Last Updated: December 15, 2026*


## 8. 💰 Real-Time Token Usage Counter ⭐ NEW

**Status:** ✅ Implemented

**Description:**
Displays real-time tracking of API token usage and estimated costs during conversations. Helps users monitor and control their API spending.

**Features:**
- 🎤 **Audio Input Tracking:** Tracks seconds of audio sent to API
- 🔊 **Audio Output Tracking:** Tracks seconds of audio received from API
- 📝 **Text Token Tracking:** Estimates input text tokens (~4 chars/token)
- 💬 **Response Tracking:** Estimates output text tokens from transcripts
- 💵 **Cost Estimation:** Real-time cost calculation based on typical pricing
- 🔄 **Live Updates:** Updates every ~5 seconds during conversation
- 📊 **Session Totals:** Shows cumulative usage for current session

**UI Display:**
```
💰 Token Usage
🎤 Audio Input:    12.3s
🔊 Audio Output:   8.5s
📝 Text Input:     45 tokens
💬 Text Output:    67 tokens
💵 Estimated Cost: $0.0023

Note: Estimates based on typical API pricing. Actual costs may vary.
```

**Pricing Assumptions:**
- Audio input: $0.005 per minute
- Audio output: $0.018 per minute
- Text: ~$0.000001 per token
- Based on typical Gemini Live API pricing (actual may vary)

**Technical Details:**
- Audio chunks tracked: 4096 samples @ 16kHz = 0.256s per chunk
- Text tokens: Rough estimate using character count / 4
- Updates token counter every 50 audio chunks
- Final calculation on session end
- Resets on disconnect

**Files Modified:**
- `frontend/src/App.jsx` - Token tracking logic
- `frontend/src/App.css` - Token counter styling

**Benefits:**
- ✅ Cost transparency - know what you're spending
- ✅ Budget control - stop if costs get too high
- ✅ Usage patterns - see what uses more tokens
- ✅ Optimization - helps identify expensive operations

**Future Enhancements:**
- Pull actual pricing from API
- Export usage reports
- Set cost alerts/limits
- Historical usage graphs
