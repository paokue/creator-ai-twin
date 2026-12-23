"""LiveKit Agents worker entrypoint.

Phase 3 wires the pipeline: Silero VAD -> Deepgram STT -> Claude (CLAUDE_CHAT_MODEL)
-> ElevenLabs TTS, with barge-in. The first thing every session does is speak the
disclosure via DisclosureGate; no turn is handled before it has played.
"""

from disclosure import DisclosureGate, spoken_intro


def main() -> None:
    gate = DisclosureGate()
    print("voice-agent skeleton:", spoken_intro("Demo", "en"))
    gate.mark_played()
    gate.require()


if __name__ == "__main__":
    main()
