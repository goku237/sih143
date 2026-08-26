"""Reseed demo database:  python seed_demo.py"""
from app.core.database import SessionLocal
from app.seed.demo_data import seed

if __name__ == "__main__":
    db = SessionLocal()
    try:
        seed(db)
        print("OK: Demo dataset seeded (5 incidents, 15 vessels, AIS tracks, attributions, evidence).")
    finally:
        db.close()
