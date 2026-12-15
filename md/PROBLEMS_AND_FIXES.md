# Problems & Fixes Log

## [2026-12-15 11:00] - API Key Exposed in Git
**Problem:** Real API key was added to `.env.example` file and committed to git
**Root Cause:** Mistakenly put actual key in template file instead of placeholder
**Solution:** 
- Replaced key with `your_api_key_here` placeholder
- Updated `.gitignore` to include multiple .env patterns
- Recommended regenerating the exposed API key
**Files Modified:** 
- `backend/.env.example`
- `.gitignore`
**Status:** ✅ Fixed - User must regenerate API key

---

## [2026-12-15 11:15] - WebSocket Connection Error (extra_headers)
**Problem:** `BaseEventLoop.create_connection() got an unexpected keyword argument 'additional_headers'`
**Root Cause:** Wrong parameter name for websockets library (should be `extra_headers` not `additional_headers`)
**Solution:** Changed parameter name in WebSocket connection
**Files Modified:** `backend/main.py`
**Status:** ✅ Fixed

---

## [2026-12-15 11:20] - Invalid Model Error (gemini-2.0-flash-exp)
**Problem:** Model `gemini-2.0-flash-exp` returned error: "not found for API version v1alpha"
**Root Cause:** This model doesn't support bidirectional streaming (live audio)
**Solution:** Updated model list to only include Live API compatible models
**Files Modified:** `backend/config.py`
**Status:** ✅ Fixed

---

## [2026-12-15 11:30] - Invalid JSON Payload (speechConfig)
**Problem:** `received 1007 (invalid frame payload data) Invalid JSON payload received. Unknown name "speechConfig"`
**Root Cause:** Incorrect API field name - voice config not supported or needs different format
**Solution:** Removed `speechConfig` from setup message (uses default voice)
**Files Modified:** `backend/main.py`
**Status:** ✅ Fixed - Voice selection needs research

---

## [2026-12-15 11:45] - Wrong API Message Format
**Problem:** Messages not being recognized by Gemini API
**Root Cause:** Using snake_case (`realtime_input`) instead of camelCase (`realtimeInput`)
**Solution:** Updated all message formats to match official API spec:
- `realtimeInput` for input messages
- `generationConfig` for config
- `outputAudioTranscription` for transcripts
**Files Modified:** `backend/main.py`
**Status:** ✅ Fixed

---

## [2026-12-15 12:00] - Voice Input Not Showing in UI
**Problem:** User's spoken words not displayed in conversation
**Root Cause:** `inputTranscription` messages not being handled in frontend
**Solution:** Added handler for `user_transcript` message type
**Files Modified:** `frontend/src/App.jsx`
**Status:** ✅ Fixed

---

## [2026-12-15 12:05] - Multiple Separate AI Messages
**Problem:** AI response split into 4 separate messages instead of one
**Root Cause:** Each transcript chunk from streaming API created new message
**Solution:** Check if last message is from same role and append instead of creating new
**Files Modified:** `frontend/src/App.jsx`
**Status:** ✅ Fixed

---

## [2026-12-15 12:10] - Duplicate/Repeated AI Text
**Problem:** AI saying same phrase multiple times in single response
**Root Cause:** Streaming chunks containing overlapping text
**Solution:** Combined consecutive assistant messages by appending text
**Files Modified:** `frontend/src/App.jsx`
**Status:** ✅ Fixed

---

## [2026-12-15 12:15] - Conversation Not Auto-Scrolling
**Problem:** New messages appear but user has to manually scroll to see them
**Root Cause:** No scroll behavior implemented
**Solution:** 
- Added `useRef` for transcript end
- Added `useEffect` to scroll on transcript changes
- Added `padding-bottom` to prevent cutoff
**Files Modified:** 
- `frontend/src/App.jsx`
- `frontend/src/App.css`
**Status:** ✅ Fixed

---

## [2026-12-15 12:18] - Non-Live Models in Dropdown
**Problem:** Models like `gemini-4-carbon`, `gemini-4-neon` shown but they're text-only
**Root Cause:** Added all Gemini 4 models without checking Live API support
**Solution:** Removed text-only models, kept only 6 live-capable models
**Files Modified:** `backend/config.py`
**Status:** ✅ Fixed

---

*All issues resolved and working as of 12:20 PM*
