"""Download helper for SIH-recommended datasets.

1. AIS — MarineCadastre AccessAIS CSVs (https://marinecadastre.gov/accessais/)
2. Satellite — Zenodo "Sentinel-1 SAR Oil Spill Dataset" record

Usage:
    python scripts/fetch_datasets.py --ais <url-to-csv-or-zip>
    python scripts/fetch_datasets.py --zenodo-record 7882684   # example record id
"""
import argparse
import os
import sys
import urllib.request

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")


def fetch(url: str, dest_dir: str):
    os.makedirs(dest_dir, exist_ok=True)
    name = os.path.basename(url.split("?")[0]) or "download.bin"
    path = os.path.join(dest_dir, name)
    print(f"↓ {url}\n  → {path}")
    urllib.request.urlretrieve(url, path)
    print("✅ done")
    return path


def zenodo_record(record_id: str):
    """List + download files of a public Zenodo record."""
    import json
    api = f"https://zenodo.org/api/records/{record_id}"
    with urllib.request.urlopen(api) as r:
        meta = json.load(r)
    title = meta.get("metadata", {}).get("title", "?")
    dest = os.path.join(OUT, "satellite", f"zenodo-{record_id}")
    print(f"Record: {title}")
    for f in meta.get("files", []):
        fetch(f["links"]["self"], dest)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--ais", help="URL to MarineCadastre AIS csv/zip")
    p.add_argument("--zenodo-record", help="Zenodo record id of SAR oil spill dataset")
    args = p.parse_args()
    if args.ais:
        fetch(args.ais, os.path.join(OUT, "ais"))
    elif args.zenodo_record:
        zenodo_record(args.zenodo_record)
    else:
        p.print_help()
        sys.exit(1)
