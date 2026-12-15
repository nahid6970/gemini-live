import { useState, useRef, useEffect } from 'react'
import './App.css'

function App() {
  const [isConnected, setIsConnected] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [transcript, setTranscript] = useState([])
  const [status, setStatus] = useState('Disconnected')
  const [error, setError] = useState(null)
  const [availableModels, setAvailableModels] = useState([])
  const [selectedModel, setSelectedModel] = useState('')
  const [isLoadingModels, setIsLoadingModels] = useState(true)
  const [textInput, setTextInput] = useState('')
  
  // Token tracking
  const [tokenUsage, setTokenUsage] = useState({
    audioInputSeconds: 0,
    audioOutputSeconds: 0,
    textInputTokens: 0,
    textOutputTokens: 0,
    totalCost: 0
  })
  const audioChunksSentRef = useRef(0)
  const sessionStartTimeRef = useRef(null)
  
  const transcriptEndRef = useRef(null)
  
  const wsRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const audioContextRef = useRef(null)
  const processorRef = useRef(null)
  const audioQueueRef = useRef([])
  const isPlayingRef = useRef(false)
  
  // Calculate token usage and cost
  const updateTokenUsage = () => {
    // Each chunk is 4096 samples at 16kHz = 0.256 seconds
    const secondsPerChunk = 4096 / 16000
    const audioInputSeconds = audioChunksSentRef.current * secondsPerChunk
    
    // Approximate costs (based on typical Gemini Live API pricing)
    // Note: Actual pricing may vary, check https://ai.google.dev/pricing
    const costPerMinuteInput = 0.005  // $0.005 per minute of audio input
    const costPerMinuteOutput = 0.018 // $0.018 per minute of audio output
    const costPerTextToken = 0.000001 // Rough estimate for text
    
    const inputCost = (audioInputSeconds / 60) * costPerMinuteInput
    const outputCost = (tokenUsage.audioOutputSeconds / 60) * costPerMinuteOutput
    const textCost = (tokenUsage.textInputTokens + tokenUsage.textOutputTokens) * costPerTextToken
    
    setTokenUsage(prev => ({
      ...prev,
      audioInputSeconds: audioInputSeconds,
      totalCost: inputCost + outputCost + textCost
    }))
  }

  // Initialize audio context for playback
  const initAudioPlayback = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)({
        sampleRate: 24000
      })
    }
  }

  // Load available models on mount
  useEffect(() => {
    fetchModels()
  }, [])

  const fetchModels = async () => {
    try {
      const response = await fetch('http://localhost:8000/models')
      const data = await response.json()
      setAvailableModels(data.models)
      setSelectedModel(data.current)
      setIsLoadingModels(false)
    } catch (err) {
      console.error('Error fetching models:', err)
      setError('Could not load models. Make sure backend is running.')
      setIsLoadingModels(false)
    }
  }

  const handleModelChange = async (modelName) => {
    if (isConnected) {
      setError('Please disconnect before changing models')
      return
    }

    try {
      const response = await fetch(`http://localhost:8000/set-model/${modelName}`, {
        method: 'POST'
      })
      const data = await response.json()
      
      if (data.success) {
        setSelectedModel(modelName)
        setError(null)
      } else {
        setError(data.error || 'Failed to change model')
      }
    } catch (err) {
      console.error('Error changing model:', err)
      setError('Failed to change model')
    }
  }

  // Play audio received from Gemini
  const playAudio = async (base64Audio) => {
    try {
      initAudioPlayback()
      const audioContext = audioContextRef.current
      
      // Decode base64 to binary
      const binaryString = atob(base64Audio)
      const bytes = new Uint8Array(binaryString.length)
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i)
      }
      
      // Convert PCM to AudioBuffer
      const int16Array = new Int16Array(bytes.buffer)
      const float32Array = new Float32Array(int16Array.length)
      
      // Convert 16-bit PCM to float32 (-1 to 1)
      for (let i = 0; i < int16Array.length; i++) {
        float32Array[i] = int16Array[i] / 32768.0
      }
      
      // Create audio buffer
      const audioBuffer = audioContext.createBuffer(1, float32Array.length, 24000)
      audioBuffer.getChannelData(0).set(float32Array)
      
      // Track output audio duration
      const durationSeconds = audioBuffer.duration
      setTokenUsage(prev => ({
        ...prev,
        audioOutputSeconds: prev.audioOutputSeconds + durationSeconds
      }))
      
      // Queue for playback
      audioQueueRef.current.push(audioBuffer)
      
      if (!isPlayingRef.current) {
        playNextInQueue()
      }
    } catch (err) {
      console.error('Error playing audio:', err)
    }
  }

  // Play next audio buffer in queue
  const playNextInQueue = () => {
    if (audioQueueRef.current.length === 0) {
      isPlayingRef.current = false
      return
    }
    
    isPlayingRef.current = true
    const audioBuffer = audioQueueRef.current.shift()
    const audioContext = audioContextRef.current
    
    const source = audioContext.createBufferSource()
    source.buffer = audioBuffer
    source.connect(audioContext.destination)
    
    source.onended = () => {
      playNextInQueue()
    }
    
    source.start(0)
  }

  // Connect to WebSocket and start conversation
  const startConversation = async () => {
    try {
      setError(null)
      setStatus('Requesting microphone access...')
      
      // Get microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true
        } 
      })
      
      mediaStreamRef.current = stream
      setStatus('Connecting to server...')
      
      // Connect to WebSocket
      const ws = new WebSocket('ws://localhost:8000/ws/gemini')
      wsRef.current = ws
      
      ws.onopen = () => {
        setIsConnected(true)
        setStatus('Connected - Start speaking!')
        startAudioCapture(stream)
      }
      
      ws.onmessage = (event) => {
        const data = JSON.parse(event.data)
        console.log('Received from server:', data.type)
        
        if (data.type === 'audio') {
          // Play audio response
          console.log('Playing audio response')
          playAudio(data.data)
        } else if (data.type === 'text') {
          // Display AI transcript - combine with previous AI message if exists
          console.log('AI said:', data.text)
          
          // Track text output tokens (rough estimate: ~4 chars per token)
          const estimatedTokens = Math.ceil(data.text.length / 4)
          setTokenUsage(prev => ({
            ...prev,
            textOutputTokens: prev.textOutputTokens + estimatedTokens
          }))
          
          setTranscript(prev => {
            // Check if last message is from assistant
            if (prev.length > 0 && prev[prev.length - 1].role === 'assistant') {
              // Append to existing message
              const updated = [...prev]
              updated[updated.length - 1].text += ' ' + data.text
              return updated
            } else {
              // Add new message
              return [...prev, { role: 'assistant', text: data.text }]
            }
          })
        } else if (data.type === 'user_transcript') {
          // Display user's voice input
          console.log('User said:', data.text)
          
          // Track text input tokens (from voice transcription)
          const estimatedTokens = Math.ceil(data.text.length / 4)
          setTokenUsage(prev => ({
            ...prev,
            textInputTokens: prev.textInputTokens + estimatedTokens
          }))
          setTranscript(prev => {
            // Check if last message is from user
            if (prev.length > 0 && prev[prev.length - 1].role === 'user') {
              // Append to existing user message
              const updated = [...prev]
              updated[updated.length - 1].text += ' ' + data.text
              return updated
            } else {
              // Add new user message
              return [...prev, { role: 'user', text: data.text }]
            }
          })
        } else if (data.type === 'turn_complete') {
          console.log('AI finished speaking')
        } else if (data.type === 'error') {
          console.error('Server error:', data.message)
          setError(data.message)
          setStatus('Error occurred')
        }
      }
      
      ws.onerror = (err) => {
        console.error('WebSocket error:', err)
        setError('Connection error. Make sure the backend is running on port 8000.')
        setStatus('Connection failed')
      }
      
      ws.onclose = () => {
        setIsConnected(false)
        setIsRecording(false)
        setStatus('Disconnected')
        stopAudioCapture()
      }
      
    } catch (err) {
      console.error('Error starting conversation:', err)
      setError(err.message || 'Failed to access microphone')
      setStatus('Error')
    }
  }

  // Capture and send audio to server
  const startAudioCapture = (stream) => {
    console.log('Starting audio capture...')
    audioChunksSentRef.current = 0
    sessionStartTimeRef.current = Date.now()
    
    const audioContext = new (window.AudioContext || window.webkitAudioContext)({
      sampleRate: 16000
    })
    
    const source = audioContext.createMediaStreamSource(stream)
    const processor = audioContext.createScriptProcessor(4096, 1, 1)
    
    let chunkCount = 0
    processor.onaudioprocess = (e) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        const inputData = e.inputBuffer.getChannelData(0)
        
        // Check audio level
        const audioLevel = Math.max(...inputData.map(Math.abs))
        if (chunkCount % 50 === 0) {
          console.log('Audio level:', audioLevel.toFixed(4))
        }
        chunkCount++
        audioChunksSentRef.current++
        
        // Update token usage every 50 chunks (~5 seconds at 16kHz with 4096 buffer)
        if (audioChunksSentRef.current % 50 === 0) {
          updateTokenUsage()
        }
        
        // Convert float32 to int16 PCM
        const int16Array = new Int16Array(inputData.length)
        for (let i = 0; i < inputData.length; i++) {
          const s = Math.max(-1, Math.min(1, inputData[i]))
          int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7FFF
        }
        
        // Convert to base64
        const uint8Array = new Uint8Array(int16Array.buffer)
        let binary = ''
        for (let i = 0; i < uint8Array.length; i++) {
          binary += String.fromCharCode(uint8Array[i])
        }
        const base64 = btoa(binary)
        
        // Send to server
        wsRef.current.send(JSON.stringify({
          type: 'audio',
          data: base64
        }))
      }
    }
    
    source.connect(processor)
    processor.connect(audioContext.destination)
    
    processorRef.current = { audioContext, source, processor }
    setIsRecording(true)
    console.log('Audio capture started successfully')
  }

  // Stop audio capture
  const stopAudioCapture = () => {
    if (processorRef.current) {
      const { audioContext, source, processor } = processorRef.current
      processor.disconnect()
      source.disconnect()
      audioContext.close()
      processorRef.current = null
    }
    
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop())
      mediaStreamRef.current = null
    }
    
    setIsRecording(false)
  }

  // End conversation
  const endConversation = () => {
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    
    stopAudioCapture()
    
    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }
    
    audioQueueRef.current = []
    isPlayingRef.current = false
    
    // Final token update before reset
    updateTokenUsage()
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      endConversation()
    }
  }, [])

  // Auto-scroll to bottom when transcript updates
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [transcript])

  // Send text message
  const sendTextMessage = () => {
    if (!textInput.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return
    }

    console.log('Sending text message:', textInput)
    
    // Track text input tokens (rough estimate: ~4 chars per token)
    const estimatedTokens = Math.ceil(textInput.length / 4)
    setTokenUsage(prev => ({
      ...prev,
      textInputTokens: prev.textInputTokens + estimatedTokens
    }))
    
    // Add to transcript
    setTranscript(prev => [...prev, { role: 'user', text: textInput }])
    
    // Send to server
    wsRef.current.send(JSON.stringify({
      type: 'text',
      text: textInput
    }))
    
    setTextInput('')
  }

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendTextMessage()
    }
  }

  return (
    <div className="app">
      <header className="header">
        <h1>🎤 Gemini Live</h1>
      </header>

      <div className="main-content">
        <div className="model-selector">
          <label htmlFor="model-select">AI Model:</label>
          <select 
            id="model-select"
            value={selectedModel} 
            onChange={(e) => handleModelChange(e.target.value)}
            disabled={isConnected || isLoadingModels}
            className="model-dropdown"
          >
            {availableModels.map(model => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>
        </div>

        <div className="status-card">
          <div className={`status-indicator ${isConnected ? 'connected' : 'disconnected'}`}>
            <div className="pulse"></div>
          </div>
          <div className="status-text">
            <span className={`status-value ${isConnected ? 'active' : ''}`}>
              {status}
            </span>
          </div>
          {isRecording && (
            <div className="recording-indicator">
              <span className="recording-dot"></span>
              Recording
            </div>
          )}
        </div>

        {error && (
          <div className="error-card">
            {error}
          </div>
        )}

        {isConnected && (
          <div className="token-counter">
            <h4>💰 Token Usage</h4>
            <div className="token-stats">
              <div className="token-stat">
                <span className="token-label">🎤 Audio Input:</span>
                <span className="token-value">{tokenUsage.audioInputSeconds.toFixed(1)}s</span>
              </div>
              <div className="token-stat">
                <span className="token-label">🔊 Audio Output:</span>
                <span className="token-value">{tokenUsage.audioOutputSeconds.toFixed(1)}s</span>
              </div>
              <div className="token-stat">
                <span className="token-label">📝 Text Input:</span>
                <span className="token-value">{tokenUsage.textInputTokens} tokens</span>
              </div>
              <div className="token-stat">
                <span className="token-label">💬 Text Output:</span>
                <span className="token-value">{tokenUsage.textOutputTokens} tokens</span>
              </div>
              <div className="token-stat total">
                <span className="token-label">💵 Estimated Cost:</span>
                <span className="token-value">${tokenUsage.totalCost.toFixed(4)}</span>
              </div>
            </div>
            <p className="token-note">
              Note: Estimates based on typical API pricing. Actual costs may vary.
            </p>
          </div>
        )}

        <div className="controls">
          {!isConnected ? (
            <button 
              className="btn btn-primary btn-large"
              onClick={startConversation}
            >
              <span className="btn-icon">🎙️</span>
              Start Conversation
            </button>
          ) : (
            <div style={{display: 'flex', gap: '1rem', flexDirection: 'column', alignItems: 'stretch', width: '100%'}}>
              <div className="text-input-container">
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="Type a message and press Enter..."
                  className="text-input"
                  disabled={!isConnected}
                />
                <button 
                  className="btn btn-send"
                  onClick={sendTextMessage}
                  disabled={!textInput.trim() || !isConnected}
                >
                  <span className="btn-icon">📤</span>
                  Send
                </button>
              </div>
              <button 
                className="btn btn-danger btn-large"
                onClick={endConversation}
                style={{alignSelf: 'center'}}
              >
                <span className="btn-icon">🛑</span>
                End Conversation
              </button>
            </div>
          )}
        </div>

        <div className="transcript-container">
          <h3>Conversation</h3>
          {transcript.length === 0 ? (
            <p className="transcript-empty">
              No messages yet
            </p>
          ) : (
            <div className="transcript">
              {transcript.map((msg, idx) => (
                <div key={idx} className={`message ${msg.role}`}>
                  <span className="message-role">
                    {msg.role === 'assistant' ? '🤖' : '👤'}
                  </span>
                  <span className="message-text">{msg.text}</span>
                </div>
              ))}
              <div ref={transcriptEndRef} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default App
