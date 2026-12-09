"""Alfa Romeo Türkiye scraper — Tofaş ARJ ortak HTTP parser."""

from shared_distributors import scrape_tofas_arj

MODEL_MAP = {
    "JUNIOR IBRIDA": "Junior Ibrida",
    "JUNIOR ELETTRICA": "Junior Elettrica",
    "TONALE": "Tonale",
    "GIULIA": "Giulia",
    "STELVIO": "Stelvio",
}


def scrape_alfa_romeo():
    return scrape_tofas_arj("Alfa Romeo", "alfa-romeo", "alfa_romeo_data.json", MODEL_MAP)


if __name__ == "__main__":
    scrape_alfa_romeo()
