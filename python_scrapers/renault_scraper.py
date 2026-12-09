"""Renault Türkiye scraper — Renault Mais ortak JSON API parser."""

from shared_distributors import scrape_renault_mais


def scrape_renault():
    return scrape_renault_mais("Renault", "renault_data.json", brand_param="")


if __name__ == "__main__":
    scrape_renault()
