"""Jeep Türkiye scraper — Tofaş ARJ ortak HTTP parser."""

from shared_distributors import scrape_tofas_arj

MODEL_MAP = {
    "AVENGER E-HYBRID": "Avenger E-Hybrid",
    "AVENGER 4XE": "Avenger 4xe",
    "AVENGER ELEKTRIKLI": "Avenger Elektrikli",
    "AVENGER ELEKTRİKLİ": "Avenger Elektrikli",
    "COMPASS E-HYBRID": "Compass E-Hybrid",
    "COMPASS": "Compass",
    "RENEGADE": "Renegade",
    "WRANGLER": "Wrangler",
    "GRAND CHEROKEE": "Grand Cherokee",
}


def scrape_jeep():
    return scrape_tofas_arj("Jeep", "jeep", "jeep_data.json", MODEL_MAP)


if __name__ == "__main__":
    scrape_jeep()
