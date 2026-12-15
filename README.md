# Gemini Live Voice Chat App

FastAPI + React application for real-time voice conversations using Google's Gemini Live API.

## Features

- 🎤 Real-time voice input via microphone
- 🔊 Audio playback of AI responses
- 🌐 WebSocket-based bidirectional streaming
- 🎨 Modern React UI with audio visualization
- ⚡ FastAPI backend with async WebSocket support

## Project Structure

```
Live/
├── backend/          # FastAPI server
│   ├── main.py      # Main application
│   ├── config.py    # Configuration
│   └── requirements.txt
├── frontend/         # React app
│   ├── src/
│   ├── public/
│   └── package.json
└── README.md
```

## Setup Instructions

### Prerequisites

- Python 3.8+
- Node.js 16+
- Google AI API Key (get from https://aistudio.google.com/app/apikey)

### Backend Setup

1. Navigate to backend directory:
```bash
cd backend
```

2. Create virtual environment:
```bash
python -m venv venv
venv\Scripts\activate  # Windows
```

3. Install dependencies:
```bash
pip install -r requirements.txt
```

4. Create `.env` file in backend directory:
```bash
GOOGLE_API_KEY=your_api_key_here
```

5. Run the server:
```bash
uvicorn main:app --reload
```

Backend runs at: http://localhost:8000

### Frontend Setup

1. Navigate to frontend directory:
```bash
cd frontend
```

2. Install dependencies:
```bash
npm install
```

3. Run development server:
```bash
npm run dev
```

Frontend runs at: http://localhost:5173

## Usage

1. Start both backend and frontend servers
2. Open http://localhost:5173 in your browser
3. Click "Start Conversation" to begin
4. Allow microphone access when prompted
5. Speak naturally - the AI will respond in real-time

## API Endpoints

- `GET /` - Health check
- `WebSocket /ws/gemini` - Real-time Gemini Live connection

## Configuration

Edit `backend/config.py` to customize:
- Model selection (gemini-3.8-live, gemini-live-2.5-flash-native-audio)
- Audio settings
- System instructions
- Voice settings

## Troubleshooting

- **No audio output**: Check browser audio permissions
- **WebSocket errors**: Ensure backend is running on port 8000
- **API errors**: Verify your Google API key in backend/.env

## License

MIT
