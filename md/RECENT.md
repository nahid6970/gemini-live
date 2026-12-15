# Recent Development Log

All sessions recorded here — no archiving, full history in one place.

---

## [2026-12-15 12:20] - Initial Project Setup & Core Features

**What We Accomplished:**
- ✅ Created FastAPI backend with WebSocket support for Gemini Live API
- ✅ Built React frontend with real-time audio streaming
- ✅ Implemented bidirectional voice chat (mic → AI → speakers)
- ✅ Added text input as alternative communication method
- ✅ Created model selection dropdown (6 live-capable models)
- ✅ Fixed API message format issues (camelCase vs snake_case)
- ✅ Implemented auto-scroll for conversation transcript
- ✅ Combined streaming transcript chunks into single messages
- ✅ Added user voice input transcription display
- ✅ Created compact, modern UI with gradient theme
- ✅ Set up complete documentation structure

**Files Created:**
- `backend/main.py` - WebSocket server with Gemini API integration
- `backend/config.py` - Configuration and model settings
- `backend/requirements.txt` - Python dependencies
- `backend/.env.example` - API key template
- `frontend/src/App.jsx` - Main React component with audio handling
- `frontend/src/App.css` - Responsive styling
- `frontend/package.json` - Node dependencies
- `frontend/vite.config.js` - Vite configuration
- `README.md` - User documentation
- `SETUP.md` - Setup instructions
- `PROJECT_OVERVIEW.md` - Architecture guide
- `dev.md` - Developer guide (this file)
- `.gitignore` - Protects API keys and sensitive files

**Technical Highlights:**
- Audio format: 16kHz PCM input → 24kHz PCM output
- WebSocket protocol: `wss://generativelanguage.googleapis.com/ws/`
- Message format: `realtimeInput` with audio/text payloads
- Transcript auto-combines: Multiple chunks → Single message
- Auto-scroll: Latest messages always visible

**Known Issues:**
- ⚠️ Initial API key was exposed in git (resolved - must regenerate)
- ⚠️ Voice configuration removed (speechConfig not supported by API)
- ⚠️ Some models in list may not support all live features

**Next Session:**
- Test with different Gemini models
- Add voice selection if API supports it differently
- Implement conversation history export
- Add audio level visualization
- Consider adding interrupt/stop speaking button

---

*Session Duration: ~3 hours*
*Status: Core functionality complete and working*
