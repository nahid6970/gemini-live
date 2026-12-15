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
  
  // Model selector popup
  const [showModelSelector, setShowModelSelector] = useState(false)
  const [modelSearch, setModelSearch] = useState('')
  
  // Settings panel
  const [showSettings, setShowSettings] = useState(false)
  const [sessionTime, setSessionTime] = useState(0)
  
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
  
  // Auto-connect on mount to warm up audio pipeline
  // This eliminates the delay on first voice message
  useEffect(() => {
    const autoConnect = async () => {
      if (!isConnected && !wsRef.current) {
        console.log('🔥 Auto-connecting and warming up audio pipeline...')
        await startConversation()
      }
    }
    
    // Connect after page loads
    const timer = setTimeout(autoConnect, 1000)
    
    return () => clearTimeout(timer)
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
    try {
      // Disconnect if currently connected
      if (isConnected) {
        console.log('Disconnecting to change model...')
        endConversation()
        await new Promise(resolve => setTimeout(resolve, 500))
      }
      
      const response = await fetch(`http://localhost:8000/set-model/${modelName}`, {
        method: 'POST'
      })
      const data = await response.json()
      
      if (data.success) {
        setSelectedModel(modelName)
        setError(null)
        setShowModelSelector(false)
        setModelSearch('')
        
        // Reconnect with new model if was connected
        if (isConnected) {
          console.log('Reconnecting with new model...')
          await new Promise(resolve => setTimeout(resolve, 500))
          await startConversation()
        }
      } else {
        setError(data.error || 'Failed to change model')
      }
    } catch (err) {
      console.error('Error changing model:', err)
      setError('Failed to change model')
    }
  }
  
  const filteredModels = availableModels.filter(model =>
    model.toLowerCase().includes(modelSearch.toLowerCase())
  )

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
      setStatus('Connecting to server...')
      
      // Connect to WebSocket without microphone first
      const ws = new WebSocket('ws://localhost:8000/ws/gemini')
      wsRef.current = ws
      
      ws.onopen = () => {
        setIsConnected(true)
        setStatus('Initializing AI...')
        console.log('✅ Connected - Initializing Gemini API...')
        
        // Initialize session timer if not already set
        if (!sessionStartTimeRef.current) {
          sessionStartTimeRef.current = Date.now()
        }
        
        // Send a silent audio packet to warm up the audio pipeline
        // This reduces delay on first real audio message
        setTimeout(() => {
          if (ws.readyState === WebSocket.OPEN) {
            console.log('Warming up audio pipeline...')
            
            // Create a small silent audio buffer (100ms of silence)
            const silentSamples = 1600 // 100ms at 16kHz
            const silentInt16 = new Int16Array(silentSamples).fill(0)
            const silentUint8 = new Uint8Array(silentInt16.buffer)
            
            // Convert to base64
            let binary = ''
            for (let i = 0; i < silentUint8.length; i++) {
              binary += String.fromCharCode(silentUint8[i])
            }
            const silentBase64 = btoa(binary)
            
            // Send silent audio to warm up the pipeline
            ws.send(JSON.stringify({
              type: 'audio',
              data: silentBase64
            }))
            
            console.log('Audio pipeline warmed up!')
            setStatus('Connected - Ready!')
          }
        }, 500)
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
  const startAudioCapture = async () => {
    // Connection should already exist from auto-connect
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      console.log('⚠️ Connection lost, reconnecting...')
      setStatus('Reconnecting...')
      await startConversation()
      
      // Brief wait for connection + audio warm-up
      await new Promise(resolve => setTimeout(resolve, 800))
      
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        setError('Failed to connect. Check if backend is running on port 8000.')
        setStatus('Connection failed')
        return
      }
    }
    
    try {
      setStatus('Requesting microphone...')
      console.log('🎤 Requesting microphone access...')
      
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
      
      console.log('Starting audio capture...')
      audioChunksSentRef.current = 0
      sessionStartTimeRef.current = sessionStartTimeRef.current || Date.now()
      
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
    
    } catch (err) {
      console.error('Error starting audio capture:', err)
      setError(err.message || 'Failed to access microphone')
    }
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
  
  // Close model selector on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (showModelSelector && !e.target.closest('.model-info') && !e.target.closest('.model-selector-popup')) {
        setShowModelSelector(false)
      }
    }
    
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showModelSelector])

  // Format session duration as e.g. "2m 05s" / "1h 03m 05s"
  const formatSessionTime = (totalSeconds) => {
    const h = Math.floor(totalSeconds / 3600)
    const m = Math.floor((totalSeconds % 3600) / 60)
    const s = totalSeconds % 60
    const pad = (n) => String(n).padStart(2, '0')
    return h > 0 ? `${h}h ${pad(m)}m ${pad(s)}s` : `${m}m ${pad(s)}s`
  }

  // Tick the session timer once per second while connected
  useEffect(() => {
    if (!isConnected || !sessionStartTimeRef.current) return
    const tick = () => setSessionTime(Math.floor((Date.now() - sessionStartTimeRef.current) / 1000))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [isConnected])

  // Auto-scroll to bottom when transcript updates
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [transcript])

  // Send text message
  const sendTextMessage = async () => {
    if (!textInput.trim()) {
      return
    }

    // Auto-connect if not connected
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      console.log('Not connected, connecting first...')
      await startConversation()
      
      // Wait a moment for connection to establish
      await new Promise(resolve => setTimeout(resolve, 1000))
      
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        setError('Failed to connect to server')
        return
      }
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
      {/* Top Bar */}
      <div className="top-bar">
        <div className="session-time">
          {isConnected && sessionStartTimeRef.current ? (
            <>Worked for {formatSessionTime(sessionTime)}</>
          ) : (
            <>Not started</>
          )}
        </div>
        
        <button 
          className="settings-btn"
          onClick={() => setShowSettings(!showSettings)}
          title="Settings"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <circle cx="12" cy="12" r="3" strokeWidth="2"/>
            <path d="M12 1v6m0 6v10M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h10M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </button>
      </div>

      {/* Settings Panel */}
      {showSettings && (
        <div className="settings-panel">
          <div className="settings-header">
            <h3>Settings</h3>
            <button className="close-btn" onClick={() => setShowSettings(false)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path d="M18 6L6 18M6 6l12 12" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </button>
          </div>
          <div className="settings-content">
            <p className="settings-empty">Settings will be available soon...</p>
          </div>
        </div>
      )}

      {/* Chat Container */}
      <div className="chat-container">
        {/* Messages */}
        <div className="messages">
          {transcript.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">🎤</div>
              <p>Start a conversation with Gemini Live</p>
              <p className="empty-hint">Press Start to begin</p>
            </div>
          ) : (
            <>
              {transcript.map((msg, idx) => (
                <div key={idx} className={`chat-message ${msg.role}`}>
                  {msg.role === 'user' && (
                    <div className="user-bubble">
                      {msg.text}
                    </div>
                  )}
                  {msg.role === 'assistant' && (
                    <div className="assistant-response">
                      {msg.text.split('\n').map((line, i) => {
                        const match = line.match(/^(\d+)\.\s(.+)/)
                        if (match) {
                          return (
                            <div key={i} className="response-line">
                              <span className="line-number">{match[1]}.</span>
                              <span className="line-text">{match[2]}</span>
                            </div>
                          )
                        }
                        return line ? <div key={i} className="response-line">{line}</div> : null
                      })}
                    </div>
                  )}
                </div>
              ))}
              <div ref={transcriptEndRef} />
            </>
          )}
        </div>

        {/* Input Bar */}
        <div className="input-bar">
          <div className="input-actions">
            <button 
              className={`action-btn mic-btn ${isRecording ? 'recording' : ''}`}
              title={isRecording ? "Stop recording" : "Start recording"}
              onClick={isRecording ? stopAudioCapture : startAudioCapture}
            >
              {isRecording ? (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="4" y="4" width="16" height="16" rx="2"/>
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </button>
          </div>

          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Ask anything, @ files, $ skills, / commands"
            className="chat-input"
          />

          <button 
            className="send-btn"
            onClick={sendTextMessage}
            disabled={!textInput.trim()}
            title={isConnected ? "Send message" : "Send (will auto-connect)"}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
            </svg>
          </button>
        </div>

        {/* Bottom Bar */}
        <div className="bottom-bar">
          <div 
            className="model-info" 
            onClick={() => setShowModelSelector(!showModelSelector)}
            style={{cursor: 'pointer'}}
            title="Click to change model"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{marginRight: '6px'}}>
              <circle cx="12" cy="12" r="3" fill="#8B5CF6"/>
              <circle cx="12" cy="12" r="10" fill="none" stroke="#8B5CF6" strokeWidth="2"/>
            </svg>
            {selectedModel || 'Select model'}
          </div>

          {showModelSelector && (
            <div className="model-selector-popup">
              <div className="model-selector-header">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" style={{position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)'}}>
                  <circle cx="11" cy="11" r="8" strokeWidth="2"/>
                  <path d="M21 21l-4.35-4.35" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                <input
                  type="text"
                  placeholder="Search models..."
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  className="model-search-input"
                  autoFocus
                />
              </div>
              <div className="model-list">
                {filteredModels.map((model, idx) => (
                  <div
                    key={model}
                    className={`model-item ${selectedModel === model ? 'selected' : ''}`}
                    onClick={() => handleModelChange(model)}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="model-icon">
                      <circle cx="12" cy="12" r="10" fill="#8B5CF6"/>
                      <path d="M12 8v8M8 12h8" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                    </svg>
                    <span className="model-name">{model}</span>
                    {selectedModel === model && (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="check-icon">
                        <polyline points="20 6 9 17 4 12" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                    <span className="model-shortcut">Ctrl+{idx + 1}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="status-info">
            <svg 
              width="16" 
              height="16" 
              viewBox="0 0 24 24" 
              fill={isConnected ? "#22c55e" : "#6b7280"}
              title={isConnected ? "Connected" : "Disconnected"}
            >
              <circle cx="12" cy="12" r="2"/>
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" 
                stroke={isConnected ? "#22c55e" : "#6b7280"} 
                strokeWidth="2" 
                strokeLinecap="round"
              />
            </svg>
          </div>

          {isConnected && (
            <div className="token-info">
              <div className="token-group">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style={{color: '#22c55e'}}>
                  <circle cx="12" cy="12" r="10"/>
                </svg>
                <span className="token-badge green" title={`Audio input: ${tokenUsage.audioInputSeconds.toFixed(1)}s`}>
                  {Math.floor(tokenUsage.audioInputSeconds)}s
                </span>
              </div>
              <div className="token-group">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style={{color: '#3b82f6'}}>
                  <circle cx="12" cy="12" r="10"/>
                </svg>
                <span className="token-badge blue" title={`Audio output: ${tokenUsage.audioOutputSeconds.toFixed(1)}s`}>
                  {Math.floor(tokenUsage.audioOutputSeconds)}s
                </span>
              </div>
              <span className="token-badge cost" title="Estimated cost">
                ${tokenUsage.totalCost.toFixed(4)}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Error Toast */}
      {error && (
        <div className="error-toast">
          {error}
        </div>
      )}
    </div>
  )
}

export default App
