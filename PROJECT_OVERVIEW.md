# Gemini Live Voice Chat - Project Overview

## 🎯 What This Project Does

A real-time voice chat application that lets you have natural spoken conversations with Google's Gemini AI. Speak into your microphone and the AI responds with voice - like talking to a real person.

## 🏗️ Architecture

### Tech Stack

**Backend:**
- **FastAPI** - Modern Python web framework with async support
- **WebSockets** - Real-time bidirectional communication
- **Google Gemini Live API** - AI voice conversation engine

**Frontend:**
- **React** - UI framework
- **Vite** - Fast development server and build tool
- **Web Audio API** - Microphone capture and audio playback

### How It Works

```
User Microphone → React App → WebSocket → FastAPI Backend → Gemini API
                                                                   ↓
User Speakers ← React App ← WebSocket ← FastAPI Backend ← Gemini API
```

1. **User speaks** into microphone
2. **React** captures audio, converts to PCM format
3. **WebSocket** sends audio chunks to backend
4. **FastAPI** forwards to Gemini Live API
5. **Gemini** processes speech, generates response
6. **Audio response** flows back through the same path
7. **React** plays audio through speakers

## 📁 Project Structure

```
Live/
├── backend/                    # FastAPI server
│   ├── main.py                # WebSocket server & routing
│   ├── config.py              # Configuration & settings
│   ├── requirements.txt       # Python dependencies
│   ├── .env.example           # Environment template
│   └── .env                   # Your API key (create this)
│
├── frontend/                   # React application
│   ├── src/
│   │   ├── App.jsx            # Main app component
│   │   ├── App.css            # Styling
│   │   ├── main.jsx           # Entry point
│   │   └── index.css          # Global styles
│   ├── public/                # Static assets
│   ├── index.html             # HTML template
│   ├── package.json           # Node dependencies
│   └── vite.config.js         # Vite configuration
│
├── README.md                   # Main documentation
├── SETUP.md                    # Setup instructions
├── PROJECT_OVERVIEW.md         # This file
├── .gitignore                 # Git ignore rules
├── start-backend.bat          # Backend launcher
└── start-frontend.bat         # Frontend launcher
```

## 🔧 Key Components

### Backend (main.py)

**WebSocket Endpoint: `/ws/gemini`**
- Accepts client connections
- Establishes connection to Gemini Live API
- Forwards audio/text bidirectionally
- Handles errors and disconnections

**Key Functions:**
- `forward_client_to_gemini()` - Sends user audio to AI
- `forward_gemini_to_client()` - Sends AI responses to user
- Audio format conversion (base64 PCM)

### Frontend (App.jsx)

**Key Features:**
- Microphone audio capture (16 kHz)
- Real-time audio streaming via WebSocket
- Audio playback queue management (24 kHz)
- UI for connection status and transcript
- Error handling and user feedback

**Audio Processing:**
- `startAudioCapture()` - Captures mic, converts to PCM
- `playAudio()` - Decodes base64, plays audio
- `playNextInQueue()` - Manages playback queue

### Configuration (config.py)

**Customizable Settings:**
- `MODEL_NAME` - AI model selection
- `VOICE_NAME` - AI voice personality
- `SYSTEM_INSTRUCTION` - AI behavior/personality
- `GOOGLE_API_KEY` - Your API key (from .env)

## 🎨 Customization Options

### Change AI Personality

Edit `backend/config.py`:
```python
SYSTEM_INSTRUCTION = """You are a helpful coding assistant.
You provide clear technical explanations."""
```

### Change Voice

Available voices:
- **Puck** - Friendly, clear (default)
- **Charon** - Deep, authoritative
- **Kore** - Warm, expressive
- **Fenrir** - Energetic
- **Aoede** - Melodic

```python
VOICE_NAME = "Charon"
```

### Change Model

```python
MODEL_NAME = "gemini-live-2.5-flash-native-audio"  # Faster, emotional
# or
MODEL_NAME = "gemini-2.0-flash-exp"  # Full features
```

### Customize UI

Edit `frontend/src/App.css`:
- Colors: Change CSS variables at top
- Layout: Modify component styles
- Animations: Adjust keyframes

## 🔐 Security Notes

**API Key Protection:**
- Never commit `.env` file to git (already in .gitignore)
- Keep your API key private
- Use environment variables for production

**CORS Settings:**
- Currently allows localhost only
- Update in `main.py` for production domains

## 🚀 Deployment Considerations

### Backend Deployment
- Use production ASGI server (gunicorn + uvicorn workers)
- Set up HTTPS/WSS for secure WebSockets
- Configure environment variables on host
- Consider rate limiting

### Frontend Deployment
- Build with `npm run build`
- Serve static files from `dist/`
- Update WebSocket URL for production backend
- Enable HTTPS

### Recommended Platforms
- **Backend**: Railway, Render, Fly.io, AWS EC2
- **Frontend**: Vercel, Netlify, Cloudflare Pages
- **Full Stack**: Railway, Render

## 📊 Performance Tips

**Audio Quality:**
- Use headphones to prevent echo
- Quiet environment for best recognition
- Chrome browser recommended

**Latency:**
- Keep backend/frontend on same network
- Use `gemini-live-2.5-flash-native-audio` for speed
- Minimize other network usage during calls

**Cost Optimization:**
- Monitor API usage on Google AI Studio
- Implement session timeouts
- Add usage limits if needed

## 🐛 Common Issues & Solutions

### Issue: "GOOGLE_API_KEY not set"
**Solution:** Create `backend/.env` with your API key

### Issue: WebSocket connection failed
**Solution:** Ensure backend is running on port 8000

### Issue: No audio output
**Solution:** 
- Check browser audio permissions
- Verify speakers are working
- Try different browser

### Issue: Microphone not working
**Solution:**
- Allow mic permissions in browser
- Check Windows mic settings
- Test mic in other apps

### Issue: High latency
**Solution:**
- Use faster model
- Check internet connection
- Close other network apps

## 📚 Learning Resources

**Gemini Live API:**
- https://ai.google.dev/gemini-api/docs/live-audio

**FastAPI:**
- https://fastapi.tiangolo.com/

**React:**
- https://react.dev/

**Web Audio API:**
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API

## 🛠️ Development Workflow

1. **Start backend** (Terminal 1):
   ```bash
   cd backend
   venv\Scripts\activate
   uvicorn main:app --reload
   ```

2. **Start frontend** (Terminal 2):
   ```bash
   cd frontend
   npm run dev
   ```

3. **Make changes** - both auto-reload
4. **Test** in browser at http://localhost:5173
5. **Check logs** in both terminals

## 🎓 Next Steps

**Beginner:**
- Change colors in App.css
- Modify system instruction
- Try different voices

**Intermediate:**
- Add text input option
- Save conversation history
- Add user preferences

**Advanced:**
- Implement user authentication
- Add multiple conversation sessions
- Deploy to production
- Add tool calling features
- Integrate with other APIs

## 📝 License

MIT License - Feel free to use and modify for your projects.
