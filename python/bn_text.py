"""Bengali text before speech: acronyms by letter names, digits in Bengali, years the way people say them. Pure Python."""
import re

ASCII_TO_BN = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
LETTERS = dict(zip("abcdefghijklmnopqrstuvwxyz", ["এ", "বি", "সি", "ডি", "ই", "এফ", "জি", "এইচ", "আই", "জে", "কে", "এল", "এম",
                                                  "এন", "ও", "পি", "কিউ", "আর", "এস", "টি", "ইউ", "ভি", "ডাবলিউ", "এক্স", "ওয়াই", "জেড"]))


def spell(match):
    word = match.group(0)
    if len(word) == 1 or (word.isupper() and len(word) <= 6):
        return "".join(LETTERS[c] for c in word.lower())
    return word


HUNDREDS = {11: "এগারো", 12: "বারো", 13: "তেরো", 14: "চৌদ্দ", 15: "পনেরো", 16: "ষোলো", 17: "সতেরো", 18: "আঠারো", 19: "উনিশ"}
BN_DIGITS = "০১২৩৪৫৬৭৮৯"


def year(match):
    """Years the way people say them: ১৯৭১ → উনিশশো একাত্তর (the normaliser would say এক হাজার নয় শত একাত্তর)."""
    n = int("".join(str(BN_DIGITS.index(c)) for c in match.group(0)))
    head, rest = divmod(n, 100)
    if head not in HUNDREDS:
        return match.group(0)
    return f"{HUNDREDS[head]}শো" + (f" {rest}".translate(ASCII_TO_BN) if rest else "")


def prepare(text):
    """Bengali script only: acronyms by letter names, digits in Bengali (the authors' normaliser says the numbers)."""
    text = re.sub(r"[A-Za-z]+", spell, text).translate(ASCII_TO_BN)
    text = re.sub(r"(?<![০-৯,.])[১][১-৯][০-৯]{2}(?![০-৯]|[,.][০-৯])", year, text)
    text = text.replace("-", " ").replace("…", ",").replace("—", ", ")
    return re.sub(r"\s+", " ", text).strip()
