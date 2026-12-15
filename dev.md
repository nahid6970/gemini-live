# Gemini Live Voice Chat - Developer Guide

A real-time voice conversation application powered by Google's Gemini Live API. Built with FastAPI backend and React frontend for seamless bidirectional audio streaming.

---

## 📋 Quick Start

### Prerequisites
- Python 3.8+
- Node.js 16+
- Google AI API Key from https://aistudio.google.com/app/apikey

### Setup Commands
```bash
# Backend
cd backend
python -m venv venv
venv\Scripts\activate  # Windows
pip install -r requirements.txt

# Create .env file with your API key
echo "GOOGLE_API_KEY=your_key_here" > .env

# Start backend
uvicorn main:app --reload

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

Access at: http://localhost:5173

---

## 📁 Project Structure

```
Live/
├── backend/                    # FastAPI server
│   ├── main.py                # WebSocket server & routing
│   ├── config.py              # Configuration & model settings
│   ├── requirements.txt       # Python dependencies
│   ├── .env                   # API key (DO NOT COMMIT)
│   └── .env.example           # Template for .env
│
├── frontend/                   # React application
│   ├── src/
│   │   ├── App.jsx            # Main app component with WebSocket logic
│   │   ├── App.css            # Styling
│   │   ├── main.jsx           # Entry point
│   │   └── index.css          # Global styles
│   ├── public/                # Static assets
│   ├── index.html             # HTML template
│   ├── package.json           # Node dependencies
│   └── vite.config.js         # Vite configuration
│
├── md/                         # Documentation folder
│   ├── RECENT.md              # Development history
│   ├── PROBLEMS_AND_FIXES.md  # Bug tracking
│   └── FEATURES.md            # Feature specs
│
├── dev.md                      # This file
├── README.md                   # User documentation
├── PROJECT_OVERVIEW.md         # Architecture guide
├── SETUP.md                    # Detailed setup instructions
├── .gitignore                 # Git ignore rules
├── start-backend.bat          # Backend launcher (Windows)
└── start-frontend.bat         # Frontend launcher (Windows)
```

---

## 🎯 Core Architecture

### Backend (FastAPI + WebSocket)
**File:** `backend/main.py`

**Key Components:**
- **WebSocket Endpoint:** `/ws/gemini` - Handles bidirectional streaming
- **Model Selection:** `GET /models` and `POST /set-model/{model}`
- **Gemini API Integration:** Connects to `wss://generativelanguage.googleapis.com/ws/`

**Flow:**
1. Client connects to `/ws/gemini`
2. Backend connects to Gemini Live API
3. Setup message sent with model config
4. Bidirectional streaming begins:
   - Client → Backend → Gemini (audio/text input)
   - Gemini → Backend → Client (audio/text output)

**Message Format:**
```python
# To Gemini
{
  "realtimeInput": {
    "audio": {"data": "base64...", "mimeType": "audio/pcm;rate=16000"}
    # or
    "text": "user message"
  }
}

# From Gemini
{
  "serverContent": {
    "modelTurn": {"parts": [...]},
    "outputTranscription": {"text": "AI response"},
    "inputTranscription": {"text": "User said"},
    "turnComplete": true
  }
}
```

### Frontend (React + Web Audio API)
**File:** `frontend/src/App.jsx`

**Key Components:**
- **Audio Capture:** Uses `AudioContext` + `ScriptProcessor` for 16kHz PCM
- **Audio Playback:** Decodes base64 PCM and plays at 24kHz
- **WebSocket Client:** Maintains connection to backend
- **Transcript Management:** Combines streaming chunks into messages

**Audio Pipeline:**
1. Microphone → Float32 → Int16 PCM → Base64 → WebSocket
2. WebSocket → Base64 → Int16 PCM → Float32 → AudioBuffer → Speakers

---

## 🔧 Configuration

### Model Settings
**File:** `backend/config.py`

**Available Live Models:**
- `gemini-4-live` - Latest (voice/video)
- `gemini-3.8-live` - 24 FPS avatars
- `gemini-live-2.5-flash-native-audio` - Stable baseline
- `gemini-2.0-flash-exp` - Experimental
- `gemini-1.5-flash` - Older stable
- `gemini-1.5-pro` - Most capable

**Key Settings:**
- `MODEL_NAME` - Default model
- `SYSTEM_INSTRUCTION` - AI personality
- `GOOGLE_API_KEY` - From .env file

### UI Customization
**File:** `frontend/src/App.css`

**CSS Variables:**
```css
--primary-color: #4285f4;
--secondary-color: #34a853;
--danger-color: #ea4335;
--bg-dark: #1a1a2e;
--bg-card: #16213e;
```

Change these to customize the color scheme.

---

## 🐛 Common Issues

### WebSocket Connection Fails
**Symptoms:** "Connection error" in UI
**Solutions:**
1. Check backend is running on port 8000
2. Verify CORS settings in `main.py`
3. Check browser console for errors

### No Audio Output
**Symptoms:** Text appears but no sound
**Solutions:**
1. Check browser audio permissions
2. Verify speaker output
3. Try different browser (Chrome recommended)

### Microphone Not Working
**Symptoms:** No recording indicator
**Solutions:**
1. Grant microphone permissions
2. Check Windows mic settings
3. Test mic in other apps

### API Key Errors
**Symptoms:** "Invalid API key" or authentication errors
**Solutions:**
1. Verify `.env` file exists in `backend/`
2. Check key format (no extra spaces)
3. Regenerate key if exposed

### Model Not Supported
**Symptoms:** "Model not found" error
**Solutions:**
1. Use only models from `AVAILABLE_MODELS` list
2. Try `gemini-3.8-live` (most reliable)
3. Check API documentation for model availability

---

## 📚 Documentation

- **[SETUP.md](SETUP.md)** - Detailed setup instructions
- **[PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md)** - Architecture deep dive
- **[README.md](README.md)** - User-facing documentation
- **[md/RECENT.md](md/RECENT.md)** - Development history
- **[md/FEATURES.md](md/FEATURES.md)** - Feature specifications

---

## 🔐 Security Notes

### API Key Protection
- `.env` file is in `.gitignore` - never commit it
- Use `.env.example` as template for sharing
- Regenerate key if accidentally exposed

### Git Safety
1. Check `.gitignore` before first commit
2. Never push `.env` files
3. Use `git status` to verify what's tracked

---

## 🚀 Deployment

### Backend
- Use gunicorn + uvicorn workers for production
- Set up HTTPS/WSS for secure WebSockets
- Configure environment variables on host
- Consider rate limiting

### Frontend
- Build: `npm run build`
- Serve static files from `dist/`
- Update WebSocket URL for production backend
- Enable HTTPS

### Recommended Platforms
- **Backend:** Railway, Render, Fly.io
- **Frontend:** Vercel, Netlify, Cloudflare Pages

---

## 📝 Development Workflow

### Starting a Session
1. Read `md/RECENT.md` (last 5 sessions)
2. Check `md/PROBLEMS_AND_FIXES.md` for known issues
3. Start both servers

### Making Changes
1. Test locally
2. Document in code comments
3. Update relevant MD files
4. Test again before committing

### Ending a Session
1. Update `md/RECENT.md` with changes
2. Document any bugs in `md/PROBLEMS_AND_FIXES.md`
3. Commit with descriptive message
4. Note next steps in RECENT.md

---

## 🎨 Code Style

### Python (Backend)
- Follow PEP 8
- Use type hints
- Document functions with docstrings
- Use async/await for I/O operations

### JavaScript (Frontend)
- Use modern ES6+ syntax
- Functional components with hooks
- Descriptive variable names
- Comments for complex logic

### Git Commits
- Use conventional commits format
- Be descriptive but concise
- Reference issues when applicable

---

## 📞 Support

For issues or questions:
1. Check documentation in `md/` folder
2. Review `PROBLEMS_AND_FIXES.md`
3. Check browser console and backend logs
4. Verify API key and model settings

---

*Last Updated: December 15, 2026*
*Project Status: Active Development*
