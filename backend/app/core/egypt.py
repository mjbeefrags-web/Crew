"""Egypt's governorates, and the checks the checkout runs on Egyptian details.

The storefront offers the same list (src/crew/lib/egypt.ts).
"""

import re

GOVERNORATES = (
    "Cairo",
    "Giza",
    "Alexandria",
    "Qalyubia",
    "Sharqia",
    "Dakahlia",
    "Gharbia",
    "Monufia",
    "Beheira",
    "Kafr El Sheikh",
    "Damietta",
    "Port Said",
    "Ismailia",
    "Suez",
    "North Sinai",
    "South Sinai",
    "Red Sea",
    "Faiyum",
    "Beni Suef",
    "Minya",
    "Asyut",
    "Sohag",
    "Qena",
    "Luxor",
    "Aswan",
    "New Valley",
    "Matrouh",
)
_BY_KEY = {name.casefold(): name for name in GOVERNORATES}

# Egypt with a little room, for the checkout map pin.
LATITUDE = (21.7, 31.9)
LONGITUDE = (24.6, 37.1)

# Letters in any script, spaces, dots, hyphens and apostrophes; no digits.
NAME = re.compile(r"^[^\W\d_][^\W\d_ .'\-]*(?:[ .'\-]+[^\W\d_]+)*[.]?$")


def governorate(value: str) -> str:
    """The governorate's canonical name, or ValueError."""
    found = _BY_KEY.get(" ".join(value.split()).casefold())
    if found is None:
        raise ValueError("Choose a governorate of Egypt.")
    return found


def national_phone(value: str) -> str:
    """An Egyptian number in national form (0XXXXXXXXX[X]), or ValueError.

    Mobiles are 11 digits (010, 011, 012, 015); landlines 9 to 10 digits
    starting 0. +20 and 0020 prefixes are accepted.
    """
    digits = re.sub(r"\D", "", value)
    if value.strip().startswith("+") or digits.startswith("0020"):
        digits = digits[2:] if digits.startswith("0020") else digits
        if not digits.startswith("20"):
            raise ValueError("Enter an Egyptian phone number.")
        digits = "0" + digits[2:]
    if re.fullmatch(r"01[0125]\d{8}", digits) or re.fullmatch(r"0[2-9]\d{7,8}", digits):
        return digits
    raise ValueError("Enter an Egyptian phone number.")


def map_link(latitude: float, longitude: float) -> str:
    """A link anyone (courier, owner) can open on a phone."""
    return f"https://www.google.com/maps?q={latitude:.6f},{longitude:.6f}"
