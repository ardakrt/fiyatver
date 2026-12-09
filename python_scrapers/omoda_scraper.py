"""Omoda Türkiye scraper — Omoda/Jaecoo ortak HTTP parser."""

from shared_distributors import scrape_omoda_jaecoo


def scrape_omoda():
    return scrape_omoda_jaecoo("Omoda", "OMODA", "omoda_data.json")


if __name__ == "__main__":
    scrape_omoda()
