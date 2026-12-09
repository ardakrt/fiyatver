"""SEAT Türkiye official price list scraper (Doğuş Seat/Cupra shared parser)."""

from shared_distributors import scrape_dogus_seat_cupra


def scrape_seat():
    return scrape_dogus_seat_cupra(
        brand_name="Seat",
        url="https://www.seat.com.tr/firsatlar/fiyat-listesi",
        output_filename="seat_data.json",
        strip_prefix="SEAT",
    )


if __name__ == "__main__":
    scrape_seat()
