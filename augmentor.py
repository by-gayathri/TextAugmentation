"""
augmentor.py
────────────
Backend module for TextForge.
Provides TextAugmentor, a single class that wraps all four augmentation
techniques.  Each technique is lazily initialised so heavy imports
(transformers, nltk corpora) only load when actually needed.
"""

from __future__ import annotations
import random
import re
from typing import Dict, List, Tuple

# ──────────────────────────────────────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────────────────────────────────────

def _tokenise(text: str) -> List[str]:
    """Very simple whitespace-aware tokeniser that preserves punctuation."""
    return text.split()


def _join(tokens: List[str]) -> str:
    return " ".join(tokens)


# ──────────────────────────────────────────────────────────────────────────────
# Synonym Replacement  (WordNet via NLTK)
# ──────────────────────────────────────────────────────────────────────────────

def _ensure_wordnet():
    import nltk
    for resource in ("wordnet", "omw-1.4", "averaged_perceptron_tagger",
                     "averaged_perceptron_tagger_eng"):
        try:
            nltk.data.find(f"corpora/{resource}" if "tagger" not in resource
                           else f"taggers/{resource}")
        except LookupError:
            nltk.download(resource, quiet=True)


def synonym_replacement(text: str, intensity: float) -> str:
    _ensure_wordnet()
    from nltk.corpus import wordnet

    words = _tokenise(text)
    n_replace = max(1, int(len(words) * intensity))
    positions = [i for i, w in enumerate(words)
                 if re.match(r"[A-Za-z]", w)]           # only real words
    random.shuffle(positions)

    replaced = 0
    for idx in positions:
        if replaced >= n_replace:
            break
        word = re.sub(r"[^A-Za-z]", "", words[idx]).lower()
        synsets = wordnet.synsets(word)
        synonyms = []
        for syn in synsets:
            for lemma in syn.lemmas():
                candidate = lemma.name().replace("_", " ")
                if candidate.lower() != word:
                    synonyms.append(candidate)
        if synonyms:
            words[idx] = random.choice(synonyms)
            replaced += 1

    return _join(words)


# ──────────────────────────────────────────────────────────────────────────────
# Random Swap
# ──────────────────────────────────────────────────────────────────────────────

def random_swap(text: str, intensity: float) -> str:
    words = _tokenise(text)
    if len(words) < 2:
        return text
    n_swaps = max(1, int(len(words) * intensity))
    for _ in range(n_swaps):
        i, j = random.sample(range(len(words)), 2)
        words[i], words[j] = words[j], words[i]
    return _join(words)


# ──────────────────────────────────────────────────────────────────────────────
# Random Insertion  (WordNet synonyms inserted at random positions)
# ──────────────────────────────────────────────────────────────────────────────

def random_insertion(text: str, intensity: float) -> str:
    _ensure_wordnet()
    from nltk.corpus import wordnet

    words = _tokenise(text)
    n_insert = max(1, int(len(words) * intensity))

    for _ in range(n_insert):
        # Pick a random content word and find a synonym to insert
        content = [re.sub(r"[^A-Za-z]", "", w).lower() for w in words if re.match(r"[A-Za-z]", w)]
        random.shuffle(content)
        inserted = False
        for word in content:
            synsets = wordnet.synsets(word)
            synonyms = []
            for syn in synsets:
                for lemma in syn.lemmas():
                    candidate = lemma.name().replace("_", " ")
                    if candidate.lower() != word:
                        synonyms.append(candidate)
            if synonyms:
                insert_pos = random.randint(0, len(words))
                words.insert(insert_pos, random.choice(synonyms))
                inserted = True
                break
        if not inserted:
            break  # no synonyms found, stop early

    return _join(words)



def random_deletion(text: str, intensity: float) -> str:
    words = _tokenise(text)
    if len(words) == 1:
        return text
    kept = [w for w in words if random.random() > intensity]
    if not kept:
        kept = [random.choice(words)]
    return _join(kept)


# ──────────────────────────────────────────────────────────────────────────────
# Back-Translation  (Helsinki-NLP MarianMT via transformers)
# ──────────────────────────────────────────────────────────────────────────────

# Cache loaded (model, tokenizer) pairs so we don't reload per sentence
_bt_cache: Dict[str, object] = {}

_LANG_MODEL = {
    "de": ("Helsinki-NLP/opus-mt-en-de", "Helsinki-NLP/opus-mt-de-en"),
    "fr": ("Helsinki-NLP/opus-mt-en-fr", "Helsinki-NLP/opus-mt-fr-en"),
    "es": ("Helsinki-NLP/opus-mt-en-es", "Helsinki-NLP/opus-mt-es-en"),
    "zh": ("Helsinki-NLP/opus-mt-en-zh", "Helsinki-NLP/opus-mt-zh-en"),
}


def _get_marian(model_name: str):
    """Load and cache a MarianMT model + tokenizer pair."""
    if model_name not in _bt_cache:
        from transformers import MarianMTModel, MarianTokenizer
        tokenizer = MarianTokenizer.from_pretrained(model_name)
        model = MarianMTModel.from_pretrained(model_name)
        _bt_cache[model_name] = (model, tokenizer)
    return _bt_cache[model_name]


def _translate(text: str, model_name: str) -> str:
    """Translate text using a MarianMT model."""
    import torch
    model, tokenizer = _get_marian(model_name)
    inputs = tokenizer([text], return_tensors="pt", padding=True, truncation=True, max_length=512)
    with torch.no_grad():
        translated = model.generate(**inputs, max_length=512, num_beams=4, early_stopping=True)
    return tokenizer.decode(translated[0], skip_special_tokens=True)


def back_translation(text: str, target_lang: str = "de") -> str:
    lang = target_lang.lower()
    if lang not in _LANG_MODEL:
        lang = "de"
    fwd_model, bwd_model = _LANG_MODEL[lang]

    intermediate = _translate(text, fwd_model)
    if not intermediate.strip():
        raise ValueError("Forward translation returned empty string.")
    back = _translate(intermediate, bwd_model)
    if not back.strip():
        raise ValueError("Backward translation returned empty string.")
    return back


# ──────────────────────────────────────────────────────────────────────────────
# Main orchestrator
# ──────────────────────────────────────────────────────────────────────────────

class TextAugmentor:
    """
    Wraps all augmentation techniques.

    Parameters
    ----------
    techniques : dict  e.g. {"synonym": True, "swap": False, ...}
    intensity  : float  fraction of words to modify (0.05 – 0.5)
    bt_lang    : str    pivot language for back-translation
    """

    def __init__(
        self,
        techniques: Dict[str, bool],
        intensity: float = 0.2,
        bt_lang: str = "de",
    ):
        self.techniques = techniques
        self.intensity = intensity
        self.bt_lang = bt_lang

    def augment(self, text: str) -> Tuple[str, List[str]]:
        """
        Apply one randomly chosen enabled technique to the sentence.

        Returns
        -------
        (augmented_text, list_of_applied_technique_names)
        """
        result = text
        applied: List[str] = []

        pool = []
        if self.techniques.get("synonym"):   pool.append("synonym")
        if self.techniques.get("swap"):      pool.append("swap")
        if self.techniques.get("deletion"):  pool.append("deletion")
        if self.techniques.get("insertion"): pool.append("insertion")
        if self.techniques.get("backtrans"): pool.append("backtrans")

        if not pool:
            return result, applied

        technique = random.choice(pool)

        try:
            if technique == "synonym":
                result = synonym_replacement(result, self.intensity)
                applied.append("Synonym Replacement")
            elif technique == "swap":
                result = random_swap(result, self.intensity)
                applied.append("Random Swap")
            elif technique == "deletion":
                result = random_deletion(result, self.intensity)
                applied.append("Random Deletion")
            elif technique == "insertion":
                result = random_insertion(result, self.intensity)
                applied.append("Random Insertion")
            elif technique == "backtrans":
                result = back_translation(result, self.bt_lang)
                applied.append("Back-Translation")
        except Exception as exc:
            applied.append(f"ERROR ({technique}): {exc}")
            result = text

        return result, applied
