"""Dacia Türkiye scraper — Renault Mais ortak JSON API parser (Playwright kaldırıldı)."""

from shared_distributors import scrape_renault_mais


def scrape_dacia():
    return scrape_renault_mais("Dacia", "dacia_data.json", brand_param="DACIA")


if __name__ == "__main__":
    scrape_dacia()
