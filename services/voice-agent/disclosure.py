"""Spoken AI disclosure (spec 12.1). Must mirror packages/shared/src/disclosure.ts (en, ko, vi)."""

SPOKEN_INTRO = {
    "en": "TwinMe AI call, inspired by {creator}.",
    "ko": "{creator}에게서 영감을 받은 TwinMe AI 전화예요.",
    "vi": "Cuộc gọi AI của TwinMe, lấy cảm hứng từ {creator}.",
}


def spoken_intro(creator: str, locale: str) -> str:
    return SPOKEN_INTRO.get(locale, SPOKEN_INTRO["en"]).format(creator=creator)


class DisclosureGate:
    """The agent must not continue a call until the disclosure has played."""

    def __init__(self) -> None:
        self.played = False

    def mark_played(self) -> None:
        self.played = True

    def require(self) -> None:
        if not self.played:
            raise RuntimeError("AI disclosure has not been played; refusing to continue the call")
