"""Jaecoo Türkiye scraper — Omoda/Jaecoo ortak HTTP parser."""

from shared_distributors import scrape_omoda_jaecoo


def scrape_jaecoo():
    return scrape_omoda_jaecoo("Jaecoo", "JAECOO", "jaecoo_data.json")


if __name__ == "__main__":
    scrape_jaecoo()
