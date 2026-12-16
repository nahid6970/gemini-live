import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import remarkBreaks from 'remark-breaks'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import './App.css'

const mergeStreamingText = (currentText, incomingText) => {
  const current = currentText.trimEnd()
  const incoming = incomingText.trim()
  if (!incoming) return currentText
  if (!current) return incoming
  if (incoming === current || current.endsWith(` ${incoming}`)) return current
  if (incoming.startsWith(`${current} `)) return incoming

  const currentWords = current.split(/\s+/)
  const incomingWords = incoming.split(/\s+/)
  const maxOverlap = Math.min(currentWords.length, incomingWords.length, 40)
  for (let overlap = maxOverlap; overlap >= 2; overlap--) {
    const currentTail = currentWords.slice(-overlap).join(' ')
    const incomingHead = incomingWords.slice(0, overlap).join(' ')
    if (currentTail === incomingHead) {
      const remainder = incomingWords.slice(overlap).join(' ')
      return remainder ? `${current} ${remainder}` : current
    }
  }

  return `${current} ${incoming}`
}

const API_BASE_URL = 'http://localhost:8000'
const TEXT_MODEL_NAME = 'gemini-3.8-flash'
const TEXT_MODEL_OPTIONS = [
  { value: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
  { value: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
  { value: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite' },
  { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' }
]

function SettingChoices({ label, value, options, onChange, icon }) {
  return (
    <div className="setting-choices" role="group" aria-label={label}>
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          className={`setting-choice ${String(value) === String(option.value) ? 'selected' : ''}`}
          onClick={() => onChange(option.value)}
          disabled={option.disabled}
          aria-pressed={String(value) === String(option.value)}
          title={option.title || option.label}
        >
          <span className="setting-choice-icon" aria-hidden="true">
            {(option.icon || icon) === 'audio' ? (
              <svg viewBox="0 0 24 24"><path d="M4 10v4m4-8v12m4-16v20m4-15v10m4-7v4" /></svg>
            ) : (option.icon || icon) === 'globe' ? (
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18m0-18a15 15 0 0 0 0 18" /></svg>
            ) : (option.icon || icon) === 'clock' ? (
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            ) : (option.icon || icon) === 'screen' ? (
              <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8m-4-4v4M7 8h10m-10 4h6" /></svg>
            ) : (option.icon || icon) === 'voice' ? (
              <svg viewBox="0 0 24 24"><path d="M3 10v4m4-8v12m4-15v18m4-15v12m4-8v4" /></svg>
            ) : (
              <svg viewBox="0 0 24 24"><path d="M5 6h14M5 12h14M5 18h9" /></svg>
            )}
          </span>
          <span className="setting-choice-label">{option.label}</span>
        </button>
      ))}
    </div>
  )
}

const formatAssistantLists = (text) => {
  // Live transcription sometimes flattens a requested list into one paragraph,
  // especially for Bengali, using " - " between labeled items.
  return text.split('\n').map((line) => {
    if (/^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(line)) return line

    const separator = /\s+-\s+(?=\S)/g
    const matches = [...line.matchAll(separator)]
    if (matches.length < 2) return line

    let isFirstItem = true
    return line.replace(separator, () => {
      if (isFirstItem) {
        isFirstItem = false
        return '\n\n- '
      }
      return '\n- '
    })
  }).join('\n')
}

const formatAssistantMath = (text) => {
  let normalizedDelimiters = text.replace(/\${3}([\s\S]*?)\${3}/g, '$$$1$$')
  const containsLatex = /\\(?:sum|prod|int|lim|frac|dfrac|tfrac|sqrt|times|div|cdot)\b/.test(normalizedDelimiters)
  if (containsLatex) {
    let insideDisplayMath = false
    normalizedDelimiters = normalizedDelimiters.split('\n').map((line) => {
      if (line.trim() === '$$') {
        insideDisplayMath = !insideDisplayMath
        return line
      }
      if (insideDisplayMath) return line

      const delimiters = line.match(/\${1,2}/g) || []
      const delimiterMatches = [...line.matchAll(/\${1,2}/g)]
      const hasBalancedSameType = delimiters.length > 0
        && delimiters.length % 2 === 0
        && delimiters.every((delimiter) => delimiter === delimiters[0])
      const delimitersReversedAroundLatex = delimiters.length === 2
        && delimiterMatches[0].index > line.search(/\\(?:sum|prod|int|lim|frac|dfrac|tfrac|sqrt)\b/)
        && /\\(?:sum|prod|int|lim|frac|dfrac|tfrac|sqrt)\b/.test(line.slice(delimiterMatches[1].index + delimiterMatches[1][0].length))
      return delimiters.length > 0 && (!hasBalancedSameType || delimitersReversedAroundLatex)
        ? line.replace(/\${1,2}/g, '')
        : line
    }).join('\n')
  }

  const mathOrCode = /(\$\$[\s\S]*?\$\$|\$[^$\n]*\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]|`[^`]*`)/g
  const bareLatexCommand = /\\(?:sum|prod|int|lim|frac|dfrac|tfrac|sqrt|times|div|cdot)\b/g
  const bareFraction = /\\(?:dfrac|tfrac|frac)\s*\{[^{}\n]*\}\s*\{[^{}\n]*\}(?:\s*\\(?:div|cdot|times|pm|mp)\s*[\d./]+)*(?:\s*=\s*[\d./]+)?/g
  const bareOperatorExpression = /[\d./]+\s*\\(?:times|div|cdot)\s*[\d./]+(?:\s*=\s*[\d./]+)?/g

  const formatBareMath = (plainText) => plainText.split('\n').map((line) => {
    const wrapBareExpressions = (value) => value
      .replace(bareFraction, (formula) => `$${formula}$`)
      .replace(bareOperatorExpression, (formula) => `$${formula}$`)
      .replace(/\\times\b/g, '×')
      .replace(/\\div\b/g, '÷')
      .replace(/\\cdot\b/g, '·')
    const command = bareLatexCommand.exec(line)
    bareLatexCommand.lastIndex = 0
    if (!command) return wrapBareExpressions(line)

    // Models often put an undelimited equation after a label, e.g. "Formula: S_n = \\sum...".
    const labelEnd = line.lastIndexOf(':', command.index)
    if (labelEnd >= 0) {
      const formulaStart = labelEnd + 1
      const formula = line.slice(formulaStart).trim()
      if (formula) {
        return `${line.slice(0, formulaStart)} $${formula.replace(/[.。]\s*$/, '')}$${/[.。]\s*$/.test(formula) ? formula.match(/[.。]\s*$/)[0] : ''}`
      }
    }

    return wrapBareExpressions(line)
  }).join('\n')

  return normalizedDelimiters
    .split(mathOrCode)
    .map((part, index) => index % 2 === 0 ? formatBareMath(part) : part)
    .join('')
}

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
  const [conversations, setConversations] = useState([])
  const [activeConversationId, setActiveConversationId] = useState(null)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [isHistoricalView, setIsHistoricalView] = useState(false)
  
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
  
  const [showSettings, setShowSettings] = useState(false)
  const [showModelSelector, setShowModelSelector] = useState(false)
  const [showTextModelSelector, setShowTextModelSelector] = useState(false)
  const [modelSearch, setModelSearch] = useState('')
  const [voiceInputMode, setVoiceInputMode] = useState(() => localStorage.getItem('voiceInputMode') || 'browser-text')
  const [keepMicOnAfterSend, setKeepMicOnAfterSend] = useState(() => localStorage.getItem('voiceKeepMicAfterAutoSend') === 'true')
  const [autoSendDelayMs, setAutoSendDelayMs] = useState(() => {
    const savedDelay = Number(localStorage.getItem('voiceAutoSendDelayMs'))
    return [0, 500, 1000, 1500, 2000, 3000].includes(savedDelay) ? savedDelay : 1500
  })
  const [speechLanguage, setSpeechLanguage] = useState(() => localStorage.getItem('speechLanguage') || '')
  const [textOnlyResponses, setTextOnlyResponses] = useState(() => localStorage.getItem('textOnlyResponses') === 'true')
  const [textModelName, setTextModelName] = useState(() => {
    const savedModel = localStorage.getItem('textModelName')
    return TEXT_MODEL_OPTIONS.some(model => model.value === savedModel) ? savedModel : TEXT_MODEL_NAME
  })
  const [isGeneratingText, setIsGeneratingText] = useState(false)
  
  const messagesRef = useRef(null)
  const shouldAutoScrollRef = useRef(true)
  const transcriptRef = useRef(transcript)
  const pendingSpokenTextRef = useRef('')
  const transcriptionDispatchTimerRef = useRef(null)
  const queuedSpokenTextRef = useRef([])
  const activeConversationIdRef = useRef(null)
  const createConversationPromiseRef = useRef(null)
  
  const wsRef = useRef(null)
  const speechRecognitionRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const processorRef = useRef(null)
  const recognizedSpeechRef = useRef('')
  const interimSpeechRef = useRef('')
  const speechPauseTimerRef = useRef(null)
  const lastSpeechResultAtRef = useRef(0)
  const manualSpeechStopRef = useRef(false)
  const keepMicOnAfterSendRef = useRef(keepMicOnAfterSend)
  const audioContextRef = useRef(null)
  const audioQueueRef = useRef([])
  const isPlayingRef = useRef(false)
  const playingAudioSourceRef = useRef(null)
  const textOnlyResponsesRef = useRef(textOnlyResponses)
  const isGeneratingTextRef = useRef(false)
  const voiceInputModeBeforeTextOnlyRef = useRef(null)

  const updateTranscript = (nextOrUpdater) => {
    const next = typeof nextOrUpdater === 'function' ? nextOrUpdater(transcriptRef.current) : nextOrUpdater
    transcriptRef.current = next
    setTranscript(next)
  }

  const flushPendingSpokenText = () => {
    if (transcriptionDispatchTimerRef.current) {
      clearTimeout(transcriptionDispatchTimerRef.current)
      transcriptionDispatchTimerRef.current = null
    }
    const spokenText = pendingSpokenTextRef.current.trim()
    pendingSpokenTextRef.current = ''
    if (!spokenText) return
    if (isGeneratingTextRef.current) {
      queuedSpokenTextRef.current.push(spokenText)
      return
    }
    void sendTextOnlyContent(spokenText, { userAlreadyAdded: true })
  }
  
  // Calculate token usage and cost
  const updateTokenUsage = () => {
    // Each native audio chunk is 512 samples at 16kHz = 0.032 seconds
    const secondsPerChunk = 512 / 16000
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

  useEffect(() => {
    if (textOnlyResponses && voiceInputMode !== 'gemini-audio') {
      voiceInputModeBeforeTextOnlyRef.current = voiceInputMode
      setVoiceInputMode('gemini-audio')
      localStorage.setItem('voiceInputMode', 'gemini-audio')
    }
  }, [textOnlyResponses, voiceInputMode])

  useEffect(() => {
    let cancelled = false
    const loadConversationHistory = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/conversations`)
        if (!response.ok) throw new Error('Could not load saved conversations')
        const data = await response.json()
        if (cancelled) return
        setConversations(data.conversations || [])
      } catch (err) {
        console.error('Could not load chat history:', err)
      } finally {
        if (!cancelled) setHistoryLoaded(true)
      }
    }

    loadConversationHistory()
    return () => { cancelled = true }
  }, [])
  
  // Auto-connect on mount to warm up audio pipeline
  // This eliminates the delay on first voice message
  useEffect(() => {
    const autoConnect = async () => {
      const needsLiveConnection = !textOnlyResponses || voiceInputMode === 'gemini-audio'
      if (historyLoaded && !isHistoricalView && needsLiveConnection && !isConnected && !wsRef.current) {
        console.log('🔥 Auto-connecting and warming up audio pipeline...')
        await startConversation()
      }
    }
    
    // Connect after page loads
    if (!historyLoaded || isHistoricalView || (textOnlyResponses && voiceInputMode !== 'gemini-audio')) return undefined
    const timer = setTimeout(autoConnect, 1000)
    
    return () => clearTimeout(timer)
  }, [historyLoaded, isHistoricalView, textOnlyResponses, voiceInputMode])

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

  const refreshConversations = async () => {
    const response = await fetch(`${API_BASE_URL}/conversations`)
    if (!response.ok) throw new Error('Could not load saved conversations')
    const data = await response.json()
    setConversations(data.conversations || [])
  }

  const ensureConversation = async (firstMessage = '') => {
    if (activeConversationIdRef.current) return activeConversationIdRef.current
    if (createConversationPromiseRef.current) return createConversationPromiseRef.current

    createConversationPromiseRef.current = (async () => {
      const response = await fetch(`${API_BASE_URL}/conversations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: firstMessage || 'New conversation', model: selectedModel })
      })
      if (!response.ok) throw new Error('Could not create a saved conversation')
      const conversation = await response.json()
      activeConversationIdRef.current = conversation.id
      setActiveConversationId(conversation.id)
      setConversations(previous => [conversation, ...previous.filter(item => item.id !== conversation.id)])
      return conversation.id
    })()

    try {
      return await createConversationPromiseRef.current
    } finally {
      createConversationPromiseRef.current = null
    }
  }

  const persistConversation = async (conversationId, messages = transcript) => {
    if (!conversationId || !messages.length) return
    const response = await fetch(`${API_BASE_URL}/conversations/${conversationId}/messages`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, model: selectedModel })
    })
    if (!response.ok) throw new Error('Could not save this conversation')
  }

  useEffect(() => {
    if (!activeConversationId || isHistoricalView || transcript.length === 0) return undefined
    const timer = setTimeout(() => {
      persistConversation(activeConversationId, transcript)
        .then(refreshConversations)
        .catch(err => console.error('Could not save chat history:', err))
    }, 600)
    return () => clearTimeout(timer)
  }, [activeConversationId, transcript, isHistoricalView, selectedModel])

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
      if (playingAudioSourceRef.current === source) playingAudioSourceRef.current = null
      playNextInQueue()
    }
    playingAudioSourceRef.current = source
    
    source.start(0)
  }

  // Connect to WebSocket and start conversation
  const startConversation = async () => {
    try {
      setError(null)
      setStatus('Connecting to server...')
      
      // Connect to WebSocket without microphone first
      const transcriptionOnly = textOnlyResponses && voiceInputMode === 'gemini-audio'
      const ws = new WebSocket(`ws://localhost:8000/ws/gemini?transcription_only=${transcriptionOnly}`)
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
      
      ws.onmessage = async (event) => {
        const data = JSON.parse(event.data)
        console.log('Received from server:', data.type)
        
        if (data.type === 'audio') {
          // Play audio response
          console.log('Playing audio response')
          if (!textOnlyResponsesRef.current) playAudio(data.data)
        } else if (data.type === 'text') {
          if (textOnlyResponsesRef.current) return
          // Display AI transcript - combine with previous AI message if exists
          console.log('AI said:', data.text)
          if (!activeConversationIdRef.current && !isHistoricalView) {
            try {
              await ensureConversation('Conversation')
            } catch (err) {
              console.error('Could not create saved conversation:', err)
            }
          }
          
          // Track text output tokens (rough estimate: ~4 chars per token)
          const estimatedTokens = Math.ceil(data.text.length / 4)
          setTokenUsage(prev => ({
            ...prev,
            textOutputTokens: prev.textOutputTokens + estimatedTokens
          }))
          
          updateTranscript(prev => {
            // Check if last message is from assistant
            if (prev.length > 0 && prev[prev.length - 1].role === 'assistant') {
              // Append to existing message
              const updated = [...prev]
              updated[updated.length - 1].text = mergeStreamingText(updated[updated.length - 1].text, data.text)
              return updated
            } else {
              // Add new message
              return [...prev, { role: 'assistant', text: data.text }]
            }
          })
        } else if (data.type === 'user_transcript') {
          // Display user's voice input
          console.log('User said:', data.text)
          if (!isHistoricalView) {
            void ensureConversation(data.text).catch(err => console.error('Could not create saved conversation:', err))
          }
          
          // Track text input tokens (from voice transcription)
          const estimatedTokens = Math.ceil(data.text.length / 4)
          setTokenUsage(prev => ({
            ...prev,
            textInputTokens: prev.textInputTokens + estimatedTokens
          }))
          updateTranscript(prev => {
            // Check if last message is from user
            if (prev.length > 0 && prev[prev.length - 1].role === 'user') {
              // Append to existing user message
              const updated = [...prev]
              updated[updated.length - 1].text = mergeStreamingText(updated[updated.length - 1].text, data.text)
              return updated
            } else {
              // Add new user message
              return [...prev, { role: 'user', text: data.text }]
            }
          })
          if (textOnlyResponsesRef.current) {
            pendingSpokenTextRef.current = mergeStreamingText(pendingSpokenTextRef.current, data.text)
            if (transcriptionDispatchTimerRef.current) clearTimeout(transcriptionDispatchTimerRef.current)
            transcriptionDispatchTimerRef.current = setTimeout(flushPendingSpokenText, 650)
          }
        } else if (data.type === 'turn_complete') {
          console.log('AI finished speaking')
          if (textOnlyResponsesRef.current) flushPendingSpokenText()
          if (voiceInputMode === 'gemini-audio' && !isHistoricalView) {
            if (!keepMicOnAfterSendRef.current && processorRef.current) {
              stopNativeAudioCapture()
            } else if (keepMicOnAfterSendRef.current && !processorRef.current) {
              setTimeout(() => {
                if (
                  keepMicOnAfterSendRef.current
                  && !processorRef.current
                  && wsRef.current?.readyState === WebSocket.OPEN
                ) {
                  void startNativeAudioCapture()
                }
              }, 200)
            }
          }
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
        cancelVoiceInput()
      }
      
    } catch (err) {
      console.error('Error starting conversation:', err)
      setError(err.message || 'Failed to access microphone')
      setStatus('Error')
    }
  }

  // Use browser speech recognition, then send the recognized phrase as text.
  const startAudioCapture = () => {
    if (voiceInputMode === 'gemini-audio') {
      void startNativeAudioCapture()
      return
    }
    startBrowserSpeechCapture()
  }

  // Stream raw microphone audio to Gemini for native multilingual recognition.
  const startNativeAudioCapture = async () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setStatus('Connecting before recording...')
      await startConversation()
      await new Promise(resolve => setTimeout(resolve, 800))
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        setError('AI connection is not ready yet. Please try again.')
        return
      }
    }

    let stream
    let audioContext
    try {
      setError(null)
      setStatus('Requesting microphone...')
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true, noiseSuppression: true }
      })
      mediaStreamRef.current = stream
      audioContext = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 })
      await audioContext.resume()
      const source = audioContext.createMediaStreamSource(stream)
      const processor = audioContext.createScriptProcessor(512, 1, 1)

      processor.onaudioprocess = event => {
        const ws = wsRef.current
        if (!ws || ws.readyState !== WebSocket.OPEN) return
        const samples = event.inputBuffer.getChannelData(0)
        const pcm = new Int16Array(samples.length)
        for (let i = 0; i < samples.length; i++) {
          const sample = Math.max(-1, Math.min(1, samples[i]))
          pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
        }
        const bytes = new Uint8Array(pcm.buffer)
        let binary = ''
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
        ws.send(JSON.stringify({ type: 'audio', data: btoa(binary) }))
        audioChunksSentRef.current++
        if (audioChunksSentRef.current % 100 === 0) updateTokenUsage()
      }

      source.connect(processor)
      processor.connect(audioContext.destination)
      processorRef.current = { audioContext, source, processor }
      audioChunksSentRef.current = 0
      setIsRecording(true)
      setStatus('Listening with Gemini Live... Click stop to send')
    } catch (err) {
      console.error('Error starting Gemini audio input:', err)
      setError(err.message || 'Could not start microphone audio')
      setStatus('Microphone failed')
      if (audioContext) void audioContext.close()
      if (stream) stream.getTracks().forEach(track => track.stop())
      mediaStreamRef.current = null
    }
  }

  const startBrowserSpeechCapture = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setError('Speech recognition is not supported in this browser. Try Chrome or Edge.')
      return
    }

    try {
      setError(null)
      setStatus('Listening...')
      recognizedSpeechRef.current = ''
      interimSpeechRef.current = ''
      manualSpeechStopRef.current = false

      const recognition = new SpeechRecognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = speechLanguage || navigator.language || 'en-US'

      recognition.onresult = (event) => {
        let interimText = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          if (result.isFinal) {
            recognizedSpeechRef.current += `${result[0].transcript} `
            interimSpeechRef.current = ''
          } else {
            interimText += result[0].transcript
          }
        }
        interimSpeechRef.current = interimText
        setTextInput(`${recognizedSpeechRef.current}${interimSpeechRef.current}`.trimStart())

        if (autoSendDelayMs > 0 && (recognizedSpeechRef.current.trim() || interimText.trim())) {
          lastSpeechResultAtRef.current = Date.now()
          clearTimeout(speechPauseTimerRef.current)
          speechPauseTimerRef.current = setTimeout(() => {
            if (speechRecognitionRef.current) {
              manualSpeechStopRef.current = false
              setStatus('Pause detected - sending...')
              speechRecognitionRef.current.stop()
            }
          }, autoSendDelayMs)
        }
      }

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error)
        if (keepMicOnAfterSendRef.current && autoSendDelayMs > 0 && event.error === 'no-speech') {
          setStatus('No speech detected - keeping mic on')
          return
        }
        setError(`Speech recognition failed: ${event.error}`)
        recognizedSpeechRef.current = ''
        interimSpeechRef.current = ''
        clearTimeout(speechPauseTimerRef.current)
        setTextInput('')
        setIsRecording(false)
        setStatus('Speech recognition failed')
        speechRecognitionRef.current = null
      }

      recognition.onend = () => {
        clearTimeout(speechPauseTimerRef.current)
        speechRecognitionRef.current = null
        const resumeAfterSend = keepMicOnAfterSendRef.current && autoSendDelayMs > 0 && !manualSpeechStopRef.current
        const restartRecognition = () => {
          setStatus('Restarting mic...')
          setTimeout(() => {
            try {
              if (manualSpeechStopRef.current) return
              speechRecognitionRef.current = recognition
              recognition.start()
            } catch (err) {
              console.warn('Could not restart speech recognition:', err)
              speechRecognitionRef.current = null
              setIsRecording(false)
              setStatus('Dictation stopped')
            }
          }, 150)
        }
        const message = `${recognizedSpeechRef.current} ${interimSpeechRef.current}`.trim()
        recognizedSpeechRef.current = ''
        interimSpeechRef.current = ''
        if (message) {
          if (autoSendDelayMs === 0 && !manualSpeechStopRef.current) {
            setIsRecording(false)
            setTextInput(message)
            setStatus('Paused - review and send the text')
            return
          }
          const remainingDelay = manualSpeechStopRef.current || autoSendDelayMs === 0
            ? 0
            : Math.max(0, autoSendDelayMs - (Date.now() - lastSpeechResultAtRef.current))
          const sendRecognizedText = () => {
            speechPauseTimerRef.current = null
            setTextInput('')
            setIsRecording(false)
            if (resumeAfterSend) {
              setStatus('Sending text - keeping mic on')
              void sendTextContent(message).finally(restartRecognition)
            } else {
              void sendTextContent(message)
            }
          }
          if (remainingDelay > 0) {
            setStatus('Waiting for pause before sending...')
            speechPauseTimerRef.current = setTimeout(sendRecognizedText, remainingDelay)
          } else {
            sendRecognizedText()
          }
        } else {
          if (resumeAfterSend) {
            restartRecognition()
          } else {
            setIsRecording(false)
            setTextInput('')
            setStatus(isConnected ? 'Connected - Ready!' : 'Disconnected')
          }
        }
      }

      recognition.onstart = () => {
        setIsRecording(true)
        setStatus(keepMicOnAfterSendRef.current
          ? 'Listening... mic will stay on after auto-send'
          : 'Listening... Click stop to send')
      }

      speechRecognitionRef.current = recognition
      recognition.start()
    } catch (err) {
      console.error('Error starting speech recognition:', err)
      setError(err.message || 'Could not start speech recognition')
      setIsRecording(false)
      setStatus('Speech recognition failed')
    }
  }

  const stopAudioCapture = () => {
    if (processorRef.current) {
      stopNativeAudioCapture()
      return
    }
    if (speechRecognitionRef.current) {
      manualSpeechStopRef.current = true
      clearTimeout(speechPauseTimerRef.current)
      setStatus('Finishing transcription...')
      speechRecognitionRef.current.stop()
    }
  }

  const stopNativeAudioCapture = () => {
    const ws = wsRef.current
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'audio_end' }))
    }
    if (processorRef.current) {
      const { audioContext, source, processor } = processorRef.current
      processor.disconnect()
      source.disconnect()
      void audioContext.close()
      processorRef.current = null
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop())
      mediaStreamRef.current = null
    }
    setIsRecording(false)
    setStatus('Audio sent to Gemini Live')
  }

  const cancelVoiceInput = () => {
    clearTimeout(speechPauseTimerRef.current)
    manualSpeechStopRef.current = false
    const recognition = speechRecognitionRef.current
    if (recognition) {
      recognition.onend = null
      recognition.stop()
      speechRecognitionRef.current = null
    }
    recognizedSpeechRef.current = ''
    interimSpeechRef.current = ''
    if (processorRef.current) {
      const { audioContext, source, processor } = processorRef.current
      processor.disconnect()
      source.disconnect()
      void audioContext.close()
      processorRef.current = null
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop())
      mediaStreamRef.current = null
    }
    setIsRecording(false)
  }

  const handleAutoSendDelayChange = (event) => {
    const delay = Number(event)
    setAutoSendDelayMs(delay)
    localStorage.setItem('voiceAutoSendDelayMs', String(delay))
    if (delay === 0) {
      keepMicOnAfterSendRef.current = false
      setKeepMicOnAfterSend(false)
      localStorage.setItem('voiceKeepMicAfterAutoSend', 'false')
    }
  }

  const handleSpeechLanguageChange = (event) => {
    const language = event
    setSpeechLanguage(language)
    localStorage.setItem('speechLanguage', language)
  }

  const handleVoiceInputModeChange = (event) => {
    const mode = event
    if (textOnlyResponses && mode !== 'gemini-audio') return
    const previousMode = voiceInputMode
    setVoiceInputMode(mode)
    localStorage.setItem('voiceInputMode', mode)
    if (textOnlyResponses && previousMode === 'gemini-audio' && mode !== 'gemini-audio' && wsRef.current) {
      endConversation()
    }
  }

  const handleTextOnlyResponsesChange = (event) => {
    const enabled = event === 'text'
    textOnlyResponsesRef.current = enabled
    setTextOnlyResponses(enabled)
    localStorage.setItem('textOnlyResponses', String(enabled))

    if (enabled) {
      if (voiceInputMode !== 'gemini-audio') {
        voiceInputModeBeforeTextOnlyRef.current = voiceInputMode
        setVoiceInputMode('gemini-audio')
        localStorage.setItem('voiceInputMode', 'gemini-audio')
      }
      if (wsRef.current) endConversation()
      audioQueueRef.current = []
      if (playingAudioSourceRef.current) {
        try { playingAudioSourceRef.current.stop() } catch {}
        playingAudioSourceRef.current.disconnect()
        playingAudioSourceRef.current = null
      }
      isPlayingRef.current = false
    } else {
      if (wsRef.current) endConversation()
      if (voiceInputModeBeforeTextOnlyRef.current) {
        setVoiceInputMode(voiceInputModeBeforeTextOnlyRef.current)
        localStorage.setItem('voiceInputMode', voiceInputModeBeforeTextOnlyRef.current)
        voiceInputModeBeforeTextOnlyRef.current = null
      }
    }
  }

  const handleTextModelChange = (model) => {
    setTextModelName(model)
    localStorage.setItem('textModelName', model)
  }

  const handleKeepMicAfterSendChange = () => {
    const keepMicOn = !keepMicOnAfterSendRef.current
    keepMicOnAfterSendRef.current = keepMicOn
    setKeepMicOnAfterSend(keepMicOn)
    localStorage.setItem('voiceKeepMicAfterAutoSend', String(keepMicOn))
    if (!keepMicOn && voiceInputMode === 'gemini-audio' && processorRef.current) {
      stopNativeAudioCapture()
    }
  }

  const openSavedConversation = async (conversationId) => {
    try {
      if (activeConversationIdRef.current && !isHistoricalView) {
        await persistConversation(activeConversationIdRef.current, transcript)
      }
      const response = await fetch(`${API_BASE_URL}/conversations/${conversationId}`)
      if (!response.ok) throw new Error('Could not open saved conversation')
      const conversation = await response.json()
      endConversation()
      activeConversationIdRef.current = conversation.id
      setActiveConversationId(conversation.id)
      updateTranscript(conversation.messages || [])
      setIsHistoricalView(true)
      setShowHistory(false)
      setError(null)
    } catch (err) {
      setError(err.message || 'Could not open saved conversation')
    }
  }

  const startNewConversation = async () => {
    const wasViewingHistory = isHistoricalView
    try {
      if (activeConversationIdRef.current && !isHistoricalView) {
        await persistConversation(activeConversationIdRef.current, transcript)
      }
    } catch (err) {
      console.error('Could not save the current conversation before starting a new one:', err)
    }

    endConversation()
    activeConversationIdRef.current = null
    setActiveConversationId(null)
    updateTranscript([])
    setTextInput('')
    setIsHistoricalView(false)
    setShowHistory(false)
    setError(null)
    sessionStartTimeRef.current = null
    audioChunksSentRef.current = 0
    setTokenUsage({
      audioInputSeconds: 0,
      audioOutputSeconds: 0,
      textInputTokens: 0,
      textOutputTokens: 0,
      totalCost: 0
    })
    await refreshConversations().catch(err => console.error('Could not refresh chat history:', err))
    const needsLiveConnection = !textOnlyResponses || voiceInputMode === 'gemini-audio'
    if (!wasViewingHistory && needsLiveConnection) {
      setTimeout(() => { void startConversation() }, 100)
    }
  }

  const deleteConversation = async (conversation) => {
    if (!window.confirm(`Delete “${conversation.title || 'New conversation'}”? This cannot be undone.`)) return

    try {
      const response = await fetch(`${API_BASE_URL}/conversations/${conversation.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Could not delete conversation')

      const isCurrentConversation = activeConversationIdRef.current === conversation.id
      if (isCurrentConversation) {
        endConversation()
        activeConversationIdRef.current = null
        setActiveConversationId(null)
        updateTranscript([])
        setIsHistoricalView(false)
        const needsLiveConnection = !textOnlyResponses || voiceInputMode === 'gemini-audio'
        if (!isHistoricalView && needsLiveConnection) setTimeout(() => { void startConversation() }, 100)
      }

      setConversations(previous => previous.filter(item => item.id !== conversation.id))
      if (isCurrentConversation) setShowHistory(false)
      setError(null)
    } catch (err) {
      setError(err.message || 'Could not delete conversation')
    }
  }

  // End conversation
  const endConversation = () => {
    if (transcriptionDispatchTimerRef.current) {
      clearTimeout(transcriptionDispatchTimerRef.current)
      transcriptionDispatchTimerRef.current = null
    }
    pendingSpokenTextRef.current = ''
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    
    cancelVoiceInput()
    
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
      if (showHistory && !e.target.closest('.history-layer')) {
        setShowHistory(false)
      }
      if (showSettings && !e.target.closest('.settings-layer') && !e.target.closest('.settings-panel')) {
        setShowSettings(false)
      }
      if (showModelSelector && !e.target.closest('.model-picker')) {
        setShowModelSelector(false)
      }
      if (showTextModelSelector && !e.target.closest('.text-model-picker')) {
        setShowTextModelSelector(false)
      }
    }
    
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showHistory, showSettings, showModelSelector, showTextModelSelector])

  // Keep the latest streamed line in view without animated movement.
  useLayoutEffect(() => {
    const messages = messagesRef.current
    if (messages && shouldAutoScrollRef.current) {
      messages.scrollTop = messages.scrollHeight
    }
  }, [transcript])

  const handleMessagesScroll = () => {
    const messages = messagesRef.current
    if (!messages) return
    shouldAutoScrollRef.current = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 80
  }

  const sendTextOnlyContent = async (text, { userAlreadyAdded = false } = {}) => {
    if (isHistoricalView) return
    if (isGeneratingTextRef.current) {
      if (userAlreadyAdded) queuedSpokenTextRef.current.push(text)
      return
    }
    isGeneratingTextRef.current = true
    setIsGeneratingText(true)
    setError(null)
    setStatus('Generating text response...')

    const currentMessages = transcriptRef.current
    const conversationMessages = userAlreadyAdded
      ? [...currentMessages]
      : [...currentMessages, { role: 'user', text }]
    const assistantMessageIndex = conversationMessages.length
    let conversationId
    let assistantText = ''

    try {
      conversationId = await ensureConversation(text)
      updateTranscript([...conversationMessages, { role: 'assistant', text: '' }])
      if (!userAlreadyAdded) {
        setTokenUsage(previous => ({
          ...previous,
          textInputTokens: previous.textInputTokens + Math.ceil(text.length / 4)
        }))
      }

      const response = await fetch(`${API_BASE_URL}/text-response`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: conversationMessages, model: textModelName })
      })
      if (!response.ok) {
        const detail = await response.text()
        throw new Error(detail || 'Text generation request failed')
      }
      if (!response.body) throw new Error('The server did not return a text stream')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let pending = ''
      const handleStreamLine = (line) => {
        if (!line.trim()) return
        const event = JSON.parse(line)
        if (event.error) throw new Error(event.error)
        if (!event.text) return

        assistantText += event.text
        setTokenUsage(previous => ({
          ...previous,
          textOutputTokens: previous.textOutputTokens + Math.ceil(event.text.length / 4)
        }))
        updateTranscript(previous => {
          const updated = [...previous]
          const message = updated[assistantMessageIndex]
          if (message?.role === 'assistant') updated[assistantMessageIndex] = { ...message, text: message.text + event.text }
          return updated
        })
      }

      while (true) {
        const { value, done } = await reader.read()
        pending += decoder.decode(value || new Uint8Array(), { stream: !done })
        const lines = pending.split('\n')
        pending = lines.pop() || ''
        lines.forEach(handleStreamLine)
        if (done) break
      }
      if (pending.trim()) handleStreamLine(pending)
      if (!assistantText) throw new Error('The text model returned an empty response')

      await persistConversation(conversationId, transcriptRef.current)
      await refreshConversations()
      setStatus('Text response complete')
    } catch (err) {
      console.error('Text-only response failed:', err)
      setError(err.message || 'Text generation failed')
      updateTranscript(previous => {
        const updated = [...previous]
        if (updated[assistantMessageIndex]?.role === 'assistant' && !updated[assistantMessageIndex].text) {
          updated.splice(assistantMessageIndex, 1)
        }
        return updated
      })
      setStatus('Text response failed')
    } finally {
      isGeneratingTextRef.current = false
      setIsGeneratingText(false)
      const queuedText = queuedSpokenTextRef.current.shift()
      if (queuedText) setTimeout(() => { void sendTextOnlyContent(queuedText, { userAlreadyAdded: true }) }, 0)
    }
  }

  // Send typed or browser-transcribed speech through the same text path.
  const sendTextContent = async (message) => {
    const text = message.trim()
    if (!text) {
      return
    }
    if (isHistoricalView) {
      setError('Open a new chat to send a message.')
      return
    }
    if (textOnlyResponses) {
      await sendTextOnlyContent(text)
      return
    }

    try {
      await ensureConversation(text)
    } catch (err) {
      console.error('Could not create saved conversation:', err)
      setError('Chat history could not be saved. Check that the backend is running.')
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

    console.log('Sending text message:', text)
    
    // Track text input tokens (rough estimate: ~4 chars per token)
    const estimatedTokens = Math.ceil(text.length / 4)
    setTokenUsage(prev => ({
      ...prev,
      textInputTokens: prev.textInputTokens + estimatedTokens
    }))
    
    // Add to transcript
    updateTranscript(prev => [...prev, { role: 'user', text }])
    
    // Send to server
    wsRef.current.send(JSON.stringify({
      type: 'text',
      text
    }))
  }

  const sendTextMessage = async () => {
    const message = textInput.trim()
    if (!message || isGeneratingText) return
    setTextInput('')
    await sendTextContent(message)
  }

  const handleTextInputChange = (event) => {
    setTextInput(event.target.value)
  }

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (!isGeneratingText) sendTextMessage()
    }
  }

  return (
    <div className="app">
      {/* Session Info */}
      {isConnected && sessionStartTimeRef.current && (
        <div className="session-info">
          Worked for {Math.floor((Date.now() - sessionStartTimeRef.current) / 1000)}s
        </div>
      )}

      <div className="history-layer">
        {showHistory && <button className="history-backdrop" aria-label="Close chat history" onClick={() => setShowHistory(false)} />}
        <button
          className="history-button"
          onClick={() => setShowHistory(value => !value)}
          title="Chat history"
          aria-label="Chat history"
          aria-expanded={showHistory}
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 6h18M3 12h18M3 18h18" />
            <circle cx="6" cy="6" r=".5" fill="currentColor" />
          </svg>
        </button>

        {showHistory && (
          <section className="history-panel" aria-label="Saved conversations">
            <div className="history-panel-header">
              <div>
                <h2>Chat history</h2>
                <p>Saved on this device</p>
              </div>
              <div className="history-header-actions">
                <button className="history-new-chat" onClick={startNewConversation}>New chat</button>
                <button className="history-close-button" onClick={() => setShowHistory(false)} title="Close chat history" aria-label="Close chat history">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
                </button>
              </div>
            </div>
            <div className="history-list">
              {conversations.length === 0 ? (
                <p className="history-empty">Your saved conversations will appear here.</p>
              ) : conversations.map(conversation => (
                <div
                  key={conversation.id}
                  className={`history-item ${activeConversationId === conversation.id ? 'active' : ''}`}
                >
                  <button className="history-item-open" onClick={() => openSavedConversation(conversation.id)}>
                    <span className="history-item-title">{conversation.title || 'New conversation'}</span>
                    <span className="history-item-meta">
                      {conversation.message_count || 0} messages · {new Date(conversation.updated_at).toLocaleString()}
                    </span>
                  </button>
                  <button
                    className="history-delete-button"
                    onClick={() => deleteConversation(conversation)}
                    title="Delete conversation"
                    aria-label={`Delete ${conversation.title || 'conversation'}`}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M3 6h18M8 6V4h8v2m3 0-.9 14H5.9L5 6m4 4v6m6-6v6" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
            {isHistoricalView && <p className="history-readonly-note">Past chats are read-only. Start a new chat to continue.</p>}
          </section>
        )}
      </div>

      <div className="settings-layer">
        {showSettings && <button className="settings-backdrop" aria-label="Close settings" onClick={() => setShowSettings(false)} />}
        <button
          className="top-settings-button"
          onClick={() => setShowSettings(value => !value)}
          title="Settings"
          aria-label="Settings"
          aria-expanded={showSettings}
        >
          <svg width="20" height="20" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path fill="currentColor" d="M600.704 64a32 32 0 0 1 30.464 22.208l35.2 109.376c14.784 7.232 28.928 15.36 42.432 24.512l112.384-24.192a32 32 0 0 1 34.432 15.36L944.32 364.8a32 32 0 0 1-4.032 37.504l-77.12 85.12a357.12 357.12 0 0 1 0 49.024l77.12 85.248a32 32 0 0 1 4.032 37.504l-88.704 153.6a32 32 0 0 1-34.432 15.296L708.8 803.904c-13.44 9.088-27.648 17.28-42.368 24.512l-35.264 109.376A32 32 0 0 1 600.704 960H423.296a32 32 0 0 1-30.464-22.208L357.696 828.48a351.616 351.616 0 0 1-42.56-24.64l-112.32 24.256a32 32 0 0 1-34.432-15.36L79.68 659.2a32 32 0 0 1 4.032-37.504l77.12-85.248a357.12 357.12 0 0 1 0-48.896l-77.12-85.248A32 32 0 0 1 79.68 364.8l88.704-153.6a32 32 0 0 1 34.432-15.296l112.32 24.256c13.568-9.152 27.776-17.408 42.56-24.64l35.2-109.312A32 32 0 0 1 423.232 64H600.64zm-23.424 64H446.72l-36.352 113.088-24.512 11.968a294.113 294.113 0 0 0-34.816 20.096l-22.656 15.36-116.224-25.088-65.28 113.152 79.68 88.192-1.92 27.136a293.12 293.12 0 0 0 0 40.192l1.92 27.136-79.808 88.192 65.344 113.152 116.224-25.024 22.656 15.296a294.113 294.113 0 0 0 34.816 20.096l24.512 11.968L446.72 896h130.688l36.48-113.152 24.448-11.904a288.282 288.282 0 0 0 34.752-20.096l22.592-15.296 116.288 25.024 65.28-113.152-79.744-88.192 1.92-27.136a293.12 293.12 0 0 0 0-40.256l-1.92-27.136 79.808-88.128-65.344-113.152-116.288 24.96-22.592-15.232a287.616 287.616 0 0 0-34.752-20.096l-24.448-11.904L577.344 128zM512 320a192 192 0 1 1 0 384 192 192 0 0 1 0-384zm0 64a128 128 0 1 0 0 256 128 128 0 0 0 0-256z" />
          </svg>
        </button>

        {showSettings && (
          <section className="settings-panel" aria-label="Application settings">
            <div className="settings-panel-header">
              <div>
                <h2>Settings</h2>
                <p>Voice input and conversation</p>
              </div>
              <button className="settings-close" onClick={() => setShowSettings(false)} aria-label="Close settings">×</button>
            </div>

            <div className="setting-field">
              <span>Voice input mode</span>
              <SettingChoices
                label="Voice input mode"
                value={voiceInputMode}
                onChange={handleVoiceInputModeChange}
                icon="audio"
                options={[
                  {
                    value: 'browser-text',
                    label: 'Browser',
                    icon: 'screen',
                    disabled: textOnlyResponses,
                    title: textOnlyResponses ? 'Gemini Live is required for text-only voice replies' : 'Browser dictation (send as text)'
                  },
                  { value: 'gemini-audio', label: 'Gemini Live', icon: 'audio', title: 'Gemini Live audio (multilingual)' }
                ]}
              />
              <small>{textOnlyResponses
                ? voiceInputMode === 'gemini-audio'
                  ? 'Gemini Live transcribes your speech; a fast text model writes the reply without voice.'
                  : 'Browser dictation transcribes your speech; choose a recognition language below.'
                : voiceInputMode === 'gemini-audio'
                  ? 'Gemini receives audio directly and can switch languages naturally.'
                  : 'Fast text submission; choose one recognition language below.'}</small>
            </div>

            <div className="setting-field">
              <span>AI response</span>
              <SettingChoices
                label="AI response"
                value={textOnlyResponses ? 'text' : 'voice'}
                onChange={handleTextOnlyResponsesChange}
                options={[
                  { value: 'voice', label: 'Voice + text', icon: 'voice' },
                  { value: 'text', label: 'Text only' }
                ]}
              />
              <small>Uses a fast text model and skips AI voice generation.</small>
            </div>

            {voiceInputMode === 'browser-text' && (
              <>
                <div className="setting-field">
                  <span>Speech recognition language</span>
                  <SettingChoices
                    label="Speech recognition language"
                    value={speechLanguage}
                    onChange={handleSpeechLanguageChange}
                    icon="globe"
                    options={[
                      { value: '', label: 'Default', title: `Browser default (${navigator.language || 'en-US'})` },
                      { value: 'en-US', label: 'English US' },
                      { value: 'en-GB', label: 'English UK' },
                      { value: 'bn-BD', label: 'বাংলা' },
                      { value: 'hi-IN', label: 'हिन्दी' }
                    ]}
                  />
                </div>

                <div className="setting-field">
                  <span>Auto-send after silence</span>
                  <SettingChoices
                    label="Auto-send after silence"
                    value={autoSendDelayMs}
                    onChange={handleAutoSendDelayChange}
                    icon="clock"
                    options={[
                      { value: 0, label: 'Off', title: 'Off — send manually' },
                      { value: 500, label: '0.5s' },
                      { value: 1000, label: '1s' },
                      { value: 1500, label: '1.5s' },
                      { value: 2000, label: '2s' },
                      { value: 3000, label: '3s' }
                    ]}
                  />
                  <small>Send dictated text after this much silence.</small>
                </div>
              </>
            )}
          </section>
        )}
      </div>

      {/* Chat Container */}
      <div className="chat-container">
        {/* Messages */}
        <div className="messages" ref={messagesRef} onScroll={handleMessagesScroll}>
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
                      <ReactMarkdown remarkPlugins={[remarkMath, remarkBreaks]} rehypePlugins={[rehypeKatex]}>
                        {formatAssistantMath(formatAssistantLists(msg.text))}
                      </ReactMarkdown>
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </div>

        {/* Input Bar */}
        <div className="input-bar">
          <textarea
            value={textInput}
            onChange={handleTextInputChange}
            onKeyDown={handleKeyPress}
            placeholder={isHistoricalView ? 'Past chats are read-only. Start a new chat to continue.' : 'Type a message or use the mic to dictate'}
            className="chat-input"
            rows={2}
            disabled={isHistoricalView || isGeneratingText}
          />

          <div className="composer-toolbar">
            <div className="composer-controls">
              <button
                className={`action-btn mic-btn ${isRecording ? 'recording' : ''}`}
                title={isRecording ? 'Stop recording' : 'Start voice input'}
                onClick={isRecording ? stopAudioCapture : startAudioCapture}
                disabled={isHistoricalView || isGeneratingText}
              >
                {isRecording ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="4" width="16" height="16" rx="2" /></svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M19 10v2a7 7 0 01-14 0v-2M12 19v4M8 23h8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>

              <button
                className={`keep-recording-toggle ${keepMicOnAfterSend ? 'active' : ''}`}
                onClick={handleKeepMicAfterSendChange}
                disabled={voiceInputMode === 'browser-text' && autoSendDelayMs === 0}
                aria-pressed={keepMicOnAfterSend}
                title={voiceInputMode === 'gemini-audio'
                  ? 'Resume Gemini Live mic after each response'
                  : autoSendDelayMs === 0
                    ? 'Enable auto-send first'
                    : 'Keep listening after each auto-sent phrase'}
              >
                <span className="keep-recording-switch" aria-hidden="true"><span /></span>
                <span>Keep mic on</span>
              </button>

              <div className="model-picker">
                <button
                  className="model-picker-button"
                  onClick={() => setShowModelSelector(value => !value)}
                  aria-expanded={showModelSelector}
                  title={isHistoricalView ? 'Start a new chat to change models' : 'Select model'}
                  disabled={isHistoricalView}
                >
                  <span className="model-picker-mark">✣</span>
                  <span className="model-picker-name">{selectedModel || 'Select model'}</span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="m6 9 6 6 6-6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
                {showModelSelector && (
                  <div className="model-selector-popup">
                    <div className="model-selector-header">
                      <input
                        type="text"
                        placeholder="Search models..."
                        value={modelSearch}
                        onChange={e => setModelSearch(e.target.value)}
                        className="model-search-input"
                        autoFocus
                      />
                    </div>
                    <div className="model-list">
                      {filteredModels.map(model => (
                        <button
                          key={model}
                          className={`model-item ${selectedModel === model ? 'selected' : ''}`}
                          onClick={() => handleModelChange(model)}
                        >
                          <span className="model-list-mark">✣</span>
                          <span className="model-name">{model}</span>
                          {selectedModel === model && <span className="model-selected-check">✓</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              {textOnlyResponses && (
                <div className="model-picker text-model-picker">
                  <button
                    className="model-picker-button text-model-picker-button"
                    onClick={() => setShowTextModelSelector(value => !value)}
                    aria-expanded={showTextModelSelector}
                    aria-label={`Select text response model, currently ${textModelName}`}
                    title="Select text response model"
                  >
                    <span className="model-picker-mark">
                      {isGeneratingText ? <span className="generation-spinner" aria-hidden="true" /> : '✣'}
                    </span>
                    <span className="model-picker-name">{textModelName}</span>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="m6 9 6 6 6-6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </button>
                  {showTextModelSelector && (
                    <div className="model-selector-popup text-model-selector-popup">
                      <div className="model-selector-header"><span>Text response model</span></div>
                      <div className="model-list">
                        {TEXT_MODEL_OPTIONS.map(model => (
                          <button
                            key={model.value}
                            className={`model-item ${textModelName === model.value ? 'selected' : ''}`}
                            onClick={() => {
                              handleTextModelChange(model.value)
                              setShowTextModelSelector(false)
                            }}
                          >
                            <span className="model-list-mark">✣</span>
                            <span className="model-name">{model.label}</span>
                            {textModelName === model.value && <span className="model-selected-check">✓</span>}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              className="send-btn"
              onClick={sendTextMessage}
              disabled={!textInput.trim() || isHistoricalView || isGeneratingText}
              title={isConnected ? 'Send message' : 'Send (will auto-connect)'}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" /></svg>
            </button>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="bottom-bar">
          {!textOnlyResponses && (
            <div className="status-info">
              <span>{isConnected ? `Connected · ${selectedModel || 'Gemini Live'}` : 'Disconnected'}</span>
            </div>
          )}

          {isConnected && (
            <div className="token-info">
              <span className="usage-item input-usage" title={`Audio input: ${tokenUsage.audioInputSeconds.toFixed(1)} seconds`}>
                <span>In</span><strong>{Math.floor(tokenUsage.audioInputSeconds)}s</strong>
              </span>
              <span className="usage-item output-usage" title={`Audio output: ${tokenUsage.audioOutputSeconds.toFixed(1)} seconds`}>
                <span>Out</span><strong>{Math.floor(tokenUsage.audioOutputSeconds)}s</strong>
              </span>
              <span className="usage-item cost-usage" title="Estimated cost">
                <span>Est.</span><strong>${tokenUsage.totalCost.toFixed(4)}</strong>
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
