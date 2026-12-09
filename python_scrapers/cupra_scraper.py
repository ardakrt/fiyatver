"""CUPRA Türkiye official price list scraper (Doğuş Seat/Cupra shared parser)."""

from shared_distributors import scrape_dogus_seat_cupra


def scrape_cupra():
    return scrape_dogus_seat_cupra(
        brand_name="Cupra",
        url="https://www.cupraofficial.com.tr/cupra-sahipleri/fiyat-listesi",
        output_filename="cupra_data.json",
        strip_prefix="CUPRA",
    )


if __name__ == "__main__":
    scrape_cupra()
