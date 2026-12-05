"""Bangladeshi pronunciation of word endings, written out so a speech model cannot guess them wrong.

Bengali spelling does not show whether a word's last consonant carries the inherent vowel: মিছিল is "michhil" but
ছিল is "chhilo". Models trained on Indian Bengali often say "michhilo". This module writes every final vowel out:
a hasanta (্) where the vowel is silent (মিছিল্), ো where it is spoken (ছিলো). Pure Python, no dependencies.

    explicit("মিছিল আর সমাবেশ নিষিদ্ধ ছিল।")  ->  "মিছিল্ আর সমাবেশ্ নিষিদ্ধো ছিলো।"
    silence(text, ["মিছিলো"])                  ->  forces a silent ending on words heard with an extra vowel
"""
import re

HASANTA = "্"
O_SIGN = "ো"
NUKTA = "়"
# ড় ঢ় য় can be one code point or a letter plus a nukta; everything here uses letter + nukta.
COMPOSED = {"ড়": "ড়", "ঢ়": "ঢ়", "য়": "য়"}


def canon(text):
    for a, b in COMPOSED.items():
        text = text.replace(a, b)
    return text


CONSONANTS = set("কখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহ")

# Short words and tatsama participles whose final vowel is spoken.
SPOKEN = set(canon("""
কত যত তত এত মত গত শত হত নত রত ভাল বড় ছোট কাল মন্দ
নিহত আহত বিগত স্বাগত অবগত সংগত সম্মত উন্নত অবনত বিরত নিরত আগত অনাগত উদ্গত প্রণত সতত সংহত বিস্তৃত
""").split())
# Silent even though the rules below would say spoken (nouns that look like verbs).
SILENT = set(canon("""
মিছিল দলিল আসল নকল বদল সকল কাল সাল খাল ডাল জাল মাল হাল পাল বিশাল কপাল সকাল দেয়াল মহল ফসল আদল জঙ্গল
রাত হাত ভাত জগত ভারত দাওয়াত শরবত বরকত হিম্মত দৌলত ইজ্জত শরীয়ত তাকত বাত সাত আট
নব সব রব শব কব কাব তালেব জনাব খারাপ
""").split())
# Verb stems (as written before the tense ending ল / ত / ব, after removing it).
VERB_STEMS = set(canon("""
কর ছি হ গে এ দি নি পে খে চাই চা যে বল দেখ শুন পড় লিখ থাক পার চল ধর মার ভাব বুঝ রাখ বস উঠ ফির জান হাস কাঁদ ডাক তুল খুল ছুট
আস যা খা দে নে পা গা শো রো ধো হাঁট নাচ ভাস নাম আন পাঠা দেখা শোনা বোঝা করা চালা জানা পালা ঘুমা দাঁড়া হারা বাঁচা লাগা জাগা ভাঙ গড় ছাড় ধরা মারা শেখা রাখা বসা
কাট খেল চিন ভুল মিল লড় জিত হার পৌঁছা ঘট বাড় কম জম গল চাল ফেল টান দৌড় ঝর পুড় ফুট খুঁজ চেয় পেয় দিয় নিয় গিয়ে
""").split())
TENSE = {"ল", "ত", "ব"}
WORD = re.compile(r"[ঀ-৿]+")


def ending(word):
    """'silent', 'spoken' or None (nothing to decide) for a word in Bengali script."""
    word = canon(word)
    nukta = word.endswith(NUKTA)
    last, before, stem = (word[-2:-1], word[-3:-2], word[:-2]) if nukta else (word[-1:], word[-2:-1], word[:-1])
    if len(word) < 2 or last not in CONSONANTS:
        return None
    if nukta and last == "য":  # য় is a glide after the vowel before it (ঢাকায়, হয়, সময়): nothing to add
        return None
    if word in SILENT:
        return "silent"
    if word in SPOKEN:
        return "spoken"
    if before == HASANTA:  # ends in a conjunct: নিষিদ্ধ, যুদ্ধ, শব্দ, ধর্ম
        return "spoken"
    if not nukta and last in TENSE and stem in VERB_STEMS:  # করল, ছিল, হত, করব
        return "spoken"
    # Verb forms with -লাম/-লেন/-তাম etc. end in a vowel or ন and are handled above or are silent.
    return "silent"


def mark(word, how):
    return word + (HASANTA if how == "silent" else O_SIGN)


def explicit(text):
    """Write every word's final inherent vowel out (্ silent, ো spoken)."""
    def fix(m):
        word = m.group(0)
        how = ending(word)
        return mark(word, how) if how else word
    return WORD.sub(fix, canon(text))


def plain(word):
    """A word without the hasanta this module may have added (a written ো is part of the word: উনিশশো)."""
    return word[:-1] if word.endswith(HASANTA) else word


def silence(text, words):
    """Force a silent ending on these words (as written in `text`, with or without our marks)."""
    targets = {plain(canon(w)) for w in words}

    def fix(m):
        word = m.group(0)
        base = plain(word)
        if base in targets and ending(base):
            return base + HASANTA
        return word
    return WORD.sub(fix, canon(text))


def extra_vowels(expected, heard):
    """Words of `expected` that were heard with an extra o at the end (মিছিল heard as মিছিলো / মিছিলও)."""
    expected, heard = canon(expected), canon(heard)
    said = WORD.findall(heard)
    found = []
    for w in WORD.findall(expected):
        base = plain(w)
        if ending(base) != "silent":
            continue
        if base + O_SIGN in said or base + "ও" in said or any(s.startswith(base) and s[len(base):] in (O_SIGN, "ও") for s in said):
            found.append(base)
    return found


if __name__ == "__main__":
    import sys
    print(explicit(" ".join(sys.argv[1:]) or "মিছিল আর সমাবেশ নিষিদ্ধ ছিল। ছাত্ররা ঠিক করল, এই ধারা তারা ভাঙবে। উনিশশো বায়ান্ন সাল।"))
