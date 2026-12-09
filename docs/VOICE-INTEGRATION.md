# Voice integration

**Phase 1:** push-to-talk dictation using the browser's built-in SpeechRecognition (no cost, no audio sent to our servers; the browser vendor may process audio). Defaults to Urdu (Pakistan) recognition; unsupported browsers hide the microphone and say why.

**Not enabled:** server transcription, text-to-speech, and any voice resembling a real person. A custom mentor voice requires `ENABLE_AUTHORIZED_CUSTOM_VOICE`, a provider key, `AUTHORIZED_VOICE_ID`, **and** recorded voice consent. Lip-synced avatars are out of scope; portraits never simulate speech.
