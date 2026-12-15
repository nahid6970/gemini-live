# Quick Setup Guide

Follow these steps to get your Gemini Live Voice Chat app running.

## Prerequisites Check

✅ Python 3.8 or higher installed
✅ Node.js 16 or higher installed
✅ Google AI API Key (get from https://aistudio.google.com/app/apikey)

## Step 1: Backend Setup

Open a terminal in the `backend` folder:

```bash
cd C:\Users\nahid\Desktop\Live\backend
```

### Create virtual environment:
```bash
python -m venv venv
```

### Activate it:
```bash
venv\Scripts\activate
```

### Install dependencies:
```bash
pip install -r requirements.txt
```

### Create .env file:
Create a file named `.env` in the backend folder with:
```
GOOGLE_API_KEY=YOUR_API_KEY_HERE
```

Replace `YOUR_API_KEY_HERE` with your actual Google AI API key.

### Start the backend server:
```bash
uvicorn main:app --reload
```

✅ Backend should now be running at http://localhost:8000

## Step 2: Frontend Setup

Open a **NEW terminal** in the `frontend` folder:

```bash
cd C:\Users\nahid\Desktop\Live\frontend
```

### Install dependencies:
```bash
npm install
```

### Start the development server:
```bash
npm run dev
```

✅ Frontend should now be running at http://localhost:5173

## Step 3: Test the App

1. Open http://localhost:5173 in your browser (Chrome recommended)
2. Click "Start Conversation"
3. Allow microphone access when prompted
4. Start speaking!

## Troubleshooting

### "GOOGLE_API_KEY not set" error
- Make sure you created the `.env` file in the `backend` folder
- Check that your API key is correct (no extra spaces)

### WebSocket connection failed
- Ensure the backend is running on port 8000
- Check if another app is using port 8000

### No audio output
- Check browser audio permissions
- Try refreshing the page
- Make sure your speakers/headphones are working

### Microphone not working
- Grant microphone permissions in browser
- Check Windows microphone settings
- Try a different browser (Chrome works best)

## Next Steps

- Customize the AI personality in `backend/config.py` (SYSTEM_INSTRUCTION)
- Change the voice in `backend/config.py` (VOICE_NAME)
- Try different models (gemini-2.0-flash-exp, gemini-live-2.5-flash-native-audio)
- Customize the UI in `frontend/src/App.css`

## Available Voices

- Puck (default) - Friendly and clear
- Charon - Deep and authoritative
- Kore - Warm and expressive
- Fenrir - Energetic
- Aoede - Melodic

Change in `backend/config.py`

## Support

If you encounter issues:
1. Check both terminals for error messages
2. Verify your API key is valid
3. Ensure both servers are running
4. Check the browser console (F12) for errors
