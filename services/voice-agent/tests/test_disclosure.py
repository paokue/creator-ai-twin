import pytest

from disclosure import DisclosureGate, SPOKEN_INTRO, spoken_intro


def test_gate_blocks_until_played():
    gate = DisclosureGate()
    with pytest.raises(RuntimeError):
        gate.require()
    gate.mark_played()
    gate.require()


def test_intro_names_creator_in_every_locale():
    for locale in SPOKEN_INTRO:
        assert "Mina" in spoken_intro("Mina", locale)


def test_unknown_locale_falls_back_to_english():
    assert spoken_intro("Mina", "xx") == "TwinMe AI call, inspired by Mina."
