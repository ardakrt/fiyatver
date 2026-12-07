import re


def tr_lower(text: str) -> str:
    """Turkish-safe lowercase (avoids U+0307 combining dot from İ.lower())."""
    return (text or "").replace("İ", "i").replace("I", "ı").lower()


def tr_upper(text: str) -> str:
    """Turkish-safe uppercase."""
    return (text or "").replace("i", "İ").replace("ı", "I").upper()


def ascii_fold_upper(text: str) -> str:
    """ASCII-folded uppercase so English/Turkish trim keywords match reliably."""
    table = str.maketrans({
        "ç": "C", "Ç": "C",
        "ğ": "G", "Ğ": "G",
        "ı": "I", "İ": "I", "i": "I",
        "ö": "O", "Ö": "O",
        "ş": "S", "Ş": "S",
        "ü": "U", "Ü": "U",
        "é": "E", "É": "E",
        "ë": "E", "Ë": "E",
        "š": "S", "Š": "S",
    })
    return (text or "").translate(table).upper()


ICE_ENGINE_RE = re.compile(
    r"\b(?:TFSI|TSI|TDI|FSI|eTSI|EcoTSI|BlueHDi|HDi|CRDi|EcoBoost|EcoBlue|PureTech|TCe|Eco-G|dCi|CDTI|Multijet|DIG-T|Skyactiv|T-GDi|GDi|Benzin|Dizel|Diesel)\b",
    re.IGNORECASE,
)

# Longest / most-specific canonical trims FIRST (matched against ascii_fold_upper)
CANONICAL_TRIMS: list[tuple[str, str]] = [
    ("COMBI LAURIN & KLEMENT CRYSTAL", "Combi Laurin & Klement Crystal"),
    ("LAURIN & KLEMENT CRYSTAL", "Laurin & Klement Crystal"),
    ("LAURIN & KLEMENT", "Laurin & Klement"),
    ("MONTE CARLO 130 EDITION", "Monte Carlo 130 Edition"),
    ("ALLGRIP GLX BLACK EDITION", "AllGrip GLX Black Edition"),
    ("GLX BLACK EDITION", "GLX Black Edition"),
    ("ST-LINE BLACK EDITION", "ST-Line Black Edition"),
    ("FR 'DARK EDITION'", "FR Dark Edition"),
    ("FR DARK EDITION", "FR Dark Edition"),
    ("PERFORMANCE DORT CEKER", "Performance Dört Çeker"),
    ("LONG RANGE DORT CEKER", "Long Range Dört Çeker"),
    ("LONG RANGE ARKADAN CEKIS", "Long Range Arkadan Çekiş"),
    ("ARKADAN CEKIS", "Arkadan Çekiş"),
    ("STEPWAY EXPRESSION", "Stepway Expression"),
    ("STEPWAY EXTREME", "Stepway Extreme"),
    ("COMBI SPORTLINE", "Combi Sportline"),
    ("COMBI PRESTIGE", "Combi Prestige"),
    ("COMBI RS", "Combi RS"),
    ("60 E-SPORTLINE", "60 e-Sportline"),
    ("60 E-PRESTIGE", "60 e-Prestige"),
    ("E-SPORTLINE", "e-Sportline"),
    ("E-PRESTIGE", "e-Prestige"),
    ("E-RS", "e-RS"),
    ("AERO PERFORMANCE", "Aero Performance"),
    ("MILD HYBRID POWER", "Mild Hybrid Power"),
    ("PRESTIGE SMART", "Prestige Smart"),
    ("PASSION X-PACK", "Passion X-Pack"),
    ("FLAME X-PACK", "Flame X-Pack"),
    ("ESPRIT ALPINE", "Esprit Alpine"),
    ("MONTE CARLO", "Monte Carlo"),
    ("ALLGRIP GLX", "AllGrip GLX"),
    ("ST-LINE X", "ST-Line X"),
    ("ST-LINE", "ST-Line"),
    ("GT-LINE S", "GT-Line S"),
    ("GT-LINE", "GT-Line"),
    ("GT LINE", "GT-Line"),
    ("VZ-LINE", "VZ-Line"),
    ("X-LINE", "X-Line"),
    ("N-LINE", "N-Line"),
    ("R-LINE", "R-Line"),
    ("S-LINE", "S line"),
    ("S LINE", "S line"),
    ("ACTIVE PRIME", "Active Prime"),
    ("ACTIVE X", "Active X"),
    ("TITANIUM X", "Titanium X"),
    ("PRIME PLUS", "Prime Plus"),
    ("FEEL BOLD", "Feel Bold"),
    ("M SPORT", "M Sport"),
    ("DESIGNPACK", "Designpack"),
    ("SKYPACK", "Skypack"),
    ("N-DESIGN", "N-Design"),
    ("SPORTLINE", "Sportline"),
    ("EXPRESSION", "Expression"),
    ("AVANTGARDE", "Avantgarde"),
    ("EVOLUTION", "Evolution"),
    ("XPERIENCE", "Xperience"),
    ("SIGNATURE", "Signature"),
    ("EXCELLENCE", "Excellence"),
    ("EXECUTIVE", "Executive"),
    ("IMPRESSION", "Impression"),
    ("EXCLUSIVE", "Exclusive"),
    ("ESSENTIAL", "Essential"),
    ("PERFORMANCE", "Performance"),
    ("ELEGANCE", "Elegance"),
    ("BUSINESS", "Business"),
    ("PRESTIGE", "Prestige"),
    ("FLAGSHIP", "Flagship"),
    ("ULTIMATE", "Ultimate"),
    ("TITANIUM", "Titanium"),
    ("PLATINUM", "Platinum"),
    ("ADVANCED", "Advanced"),
    ("SUPREME", "Supreme"),
    ("IMPULSE", "Impulse"),
    ("EXTREME", "Extreme"),
    ("JOURNEY", "Journey"),
    ("PREMIUM", "Premium"),
    ("DYNAMIC", "Dynamic"),
    ("ADVANCE", "Advance"),
    ("COMFORT", "Comfort"),
    ("CONCEPT", "Concept"),
    ("PASSION", "Passion"),
    ("TECHNO", "Techno"),
    ("ICONIC", "Iconic"),
    ("LUXURY", "Luxury"),
    ("SELECT", "Select"),
    ("DESIGN", "Design"),
    ("VISION", "Vision"),
    ("DREAM", "Dream"),
    ("FLAME", "Flame"),
    ("SHINE", "Shine"),
    ("ELITE", "Elite"),
    ("STYLE", "Style"),
    ("ALLURE", "Allure"),
    ("ACTIVE", "Active"),
    ("TEKNA", "Tekna"),
    ("SPORT", "Sport"),
    ("COOL", "Cool"),
    ("LIFE", "Life"),
    ("LIVE", "Live"),
    ("FEEL", "Feel"),
    ("BASE", "Base"),
    ("LONG", "Long"),
    ("SHORT", "Short"),
    ("AMG", "AMG"),
    ("GLX", "GLX"),
    ("VZ", "VZ"),
    ("FR", "FR"),
    ("RS", "RS"),
    ("GT", "GT"),
    ("L4H3", "L4H3"),
    ("L4H2", "L4H2"),
    ("L3", "L3"),
    ("L2", "L2"),
]


def _derive_fallback_trim(clean_raw: str, model_name: str = "") -> str:
    """Derives a clean powertrain/edition trim label when a brand uses engine-line naming (e.g. Audi, Porsche, Ami)."""
    work = re.sub(r"\(\s*202[0-9]\s*\)", "", clean_raw).strip()
    work = re.sub(r"\d{1,3}(?:\.\d{3}){1,3}\*?\s*(?:₺|TL)", "", work, flags=re.IGNORECASE).strip()

    if model_name:
        # Remove leading brand/model words carefully
        for token in [model_name, model_name.replace("Coupé", "Coupe")]:
            if token:
                work = re.sub(r"^" + re.escape(token) + r"\b", "", work, flags=re.IGNORECASE).strip()

    work = re.sub(
        r"^(?:Audi|Porsche|Citroen|Citroën|SWM|Tesla|Toyota|Yeni)\b\s*",
        "",
        work,
        flags=re.IGNORECASE,
    ).strip()
    work = re.sub(r"^(?:SUV|Sedan|Sportback|Avant|Coupe|Coupé)\b\s*", "", work, flags=re.IGNORECASE).strip()
    work = re.sub(r"\s+PI\b", "", work).strip()
    work = re.sub(r"\s+", " ", work).strip(" -–—/.,")

    if work and 2 <= len(work) <= 44 and not re.search(r"fiyat|kampanya|liste", work, re.IGNORECASE):
        return work

    if model_name and "PRO" in ascii_fold_upper(model_name):
        return "Pro"
    if "ELECTRIC" in ascii_fold_upper(clean_raw) or "ELEKTRIK" in ascii_fold_upper(clean_raw):
        return "Electric"
    return "Base"


def parse_trim_data(raw_name, model_name=""):
    """
    Ham araç versiyon isminden (Örn: "Allure 1.2 PureTech 130hp EAT8")
    Donanım(Trim), Motor, Vites ve Yakıt tipini ayrıştırır.
    """
    clean_raw = re.sub(r"\s+", " ", (raw_name or "")).strip()

    if model_name:
        text = re.sub(re.escape(model_name), "", clean_raw, flags=re.IGNORECASE).strip()
        import_brand_names = [
            "PEUGEOT", "RENAULT", "FIAT", "VOLKSWAGEN", "AUDI", "BMW", "TOYOTA", "FORD",
            "MERCEDES-BENZ", "MERCEDES", "HYUNDAI", "NISSAN", "HONDA", "CHERY", "OPEL",
            "DACIA", "CITROEN", "CITROËN", "SKODA", "ŠKODA", "KIA", "SEAT", "MG", "VOLVO",
            "SUZUKI", "MINI", "CUPRA", "JEEP", "BYD", "TESLA", "TOGG", "PORSCHE", "LEXUS",
            "LAND ROVER", "ALFA ROMEO", "SUBARU", "ISUZU", "MAXUS", "SWM", "JAECOO", "OMODA",
        ]
        for b in import_brand_names:
            text = re.sub(r"\b" + re.escape(b) + r"\b", "", text, flags=re.IGNORECASE).strip()
    else:
        text = clean_raw

    formatted_trim = None
    matched_pattern = None
    folded_text = ascii_fold_upper(text)
    folded_raw = ascii_fold_upper(clean_raw)

    for pat, label in CANONICAL_TRIMS:
        regex = r"(?<![A-Z0-9])" + re.escape(pat) + r"(?![A-Z0-9])"
        if re.search(regex, folded_text) or re.search(regex, folded_raw):
            formatted_trim = label
            matched_pattern = pat
            break

    if not formatted_trim:
        formatted_trim = _derive_fallback_trim(clean_raw, model_name)

    fuel = "Benzin"
    gear = "Manuel"
    raw_lower = tr_lower(clean_raw)

    # Yakıt tespiti (öncelik: Hybrid -> Dizel -> saf Elektrik [ICE işaretçileri hariç])
    if re.search(
        r"BlueHDi|Dizel|\bTDI\b|\bdCi\b|\bCRDi\b|\bCDTI\b|Multijet|EcoBlue|\bD-4D\b",
        clean_raw,
        re.IGNORECASE,
    ) and not re.search(r"DIG-T|PureTech", clean_raw, re.IGNORECASE):
        fuel = "Dizel"

    is_hybrid = bool(
        re.search(
            r"hybrid|hibrit|e-hybrid|ehybrid|mild hybrid|edcs6|\bmhev\b|\bhev\b|\bphev\b|dm-i",
            raw_lower,
            re.IGNORECASE,
        )
    )
    if is_hybrid:
        fuel = "Hybrid"

    has_ice = bool(ICE_ENGINE_RE.search(clean_raw))
    is_electric_keyword = bool(
        re.search(r"elektrik|electric|\bev\b|\bbev\b|e-tron", raw_lower, re.IGNORECASE)
        or (re.search(r"\bkw\b", clean_raw, re.IGNORECASE) and not has_ice)
    )
    is_electric_model = (
        model_name.upper().startswith("E-")
        or clean_raw.upper().startswith("E-")
        or "TESLA" in folded_raw
        or "TAYCAN" in folded_raw
    )
    if (is_electric_keyword or is_electric_model) and not is_hybrid:
        fuel = "Elektrik"

    gear_pattern = (
        r"\b(?:EAT8|EAT6|eDCS6|Otomatik|DSG|EDC|CVT|e-CVT|AMT|AT|Auto|DCT|Xtronic|"
        r"9G-Tronic|7G-Tronic|8G-eDCT|Steptronic|Tiptronic|Tiptronik|Multidrive|6AT|8AT)\b|"
        r"S[\s-]tronic|(?<![A-Za-z])A/T(?![A-Za-z])"
    )
    if re.search(gear_pattern, clean_raw, re.IGNORECASE):
        gear = "Otomatik"

    if fuel in ("Elektrik", "Hybrid"):
        gear = "Otomatik"

    # Motor metnini temizleme
    engine = text
    if matched_pattern:
        # Remove matched trim phrase case-insensitively (accounting for Turkish dotted/dotless i)
        i_flex = re.escape(matched_pattern).replace("I", "[Iİiı]").replace("S", "[SŞsş]").replace("C", "[CÇcç]").replace("G", "[GĞgğ]").replace("U", "[UÜuü]").replace("O", "[OÖoö]")
        engine = re.sub(r"(?<![A-Za-z0-9])" + i_flex + r"(?![A-Za-z0-9])", "", engine, flags=re.IGNORECASE).strip()

    strip_tokens = (
        gear_pattern
        + r"|\b(?:Manuel|MT6|MT5|MT|4x4|4X4|4x2|AWD|4WD|FWD|Benzinli|Benzin|Dizel|Hibrit|Hybrid|Elektrikli|Elektrik|SUV)\b|"
        r"S&S|(?<![A-Za-z])M/T(?![A-Za-z])|(?<![A-Za-z])A/T(?![A-Za-z])"
    )
    engine = re.sub(strip_tokens, "", engine, flags=re.IGNORECASE).strip()

    engine = re.sub(r"\(\s*202[0-9]\s*\)", "", engine).strip()
    engine = re.sub(r"\d{1,3}(?:\.\d{3}){1,3}\*?\s*(?:₺|TL)", "", engine, flags=re.IGNORECASE).strip()
    engine = re.sub(r"\d[\d.*]*\s*(?:₺|TL)", "", engine, flags=re.IGNORECASE).strip()
    engine = re.sub(r"-\s*(?:₺|TL)", "", engine, flags=re.IGNORECASE).strip()
    engine = re.sub(r"%\d+", "", engine).strip()
    engine = re.sub(r"\bDetay\b", "", engine, flags=re.IGNORECASE).strip()
    engine = re.sub(r"\*+", "", engine).strip()
    engine = re.sub(r"(\d\.\d{3})\s*cm\b", r"\1 cm³", engine)

    # Clean empty parentheses & repeated commas
    engine = re.sub(r"\(\s*\)", "", engine)
    engine = re.sub(r",\s*,+", ",", engine)
    engine = re.sub(r"\s+", " ", engine)
    engine = engine.strip(" -–—/.,")
    if engine.startswith("(") and not engine.endswith(")"):
        engine = engine.lstrip("(").strip()
    elif engine.endswith(")") and "(" not in engine:
        engine = engine.rstrip(")").strip()

    if not engine or engine.isspace() or len(engine) <= 1:
        engine = "Elektrik Motor" if fuel == "Elektrik" else formatted_trim

    engine = engine[:50]

    return {
        "trim_name": formatted_trim,
        "engine": engine,
        "gear": gear,
        "fuel": fuel,
    }
