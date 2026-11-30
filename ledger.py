import os, json, uuid
from datetime import date, datetime
from cryptography.fernet import Fernet, InvalidToken
from dotenv import load_dotenv

load_dotenv()
DATA_DIR = os.getenv("DATA_DIR", ".")
os.makedirs(DATA_DIR, exist_ok=True)
DATA_FILE = os.path.join(DATA_DIR, "ledger.enc")
KEY_FILE = os.path.join(DATA_DIR, "ledger.key")
SEED = ["Ramesh Sharma", "Ramesh Gupta", "Suresh Patel", "Mahesh Verma"]  # synthetic


def _key():
    k = (os.getenv("LEDGER_KEY") or "").strip()
    if k:
        return k.encode()
    if os.path.exists(KEY_FILE):                 # no .env: reuse the key made on first run
        with open(KEY_FILE, "rb") as f:
            return f.read().strip()
    k = Fernet.generate_key()
    with open(KEY_FILE, "wb") as f:
        f.write(k)
    return k


class Ledger:
    def __init__(self):
        self.fernet = Fernet(_key())
        self.customers, self.entries = {}, []
        self.load()

    def _seed(self):
        self.customers = {n: {"limit": 500, "opted_in": False} for n in SEED}
        self.entries = []

    def load(self):
        if os.path.exists(DATA_FILE):
            try:
                with open(DATA_FILE, "rb") as f:
                    d = json.loads(self.fernet.decrypt(f.read()))
                self.customers, self.entries = d["customers"], d["entries"]
                return
            except InvalidToken:
                print("Ledger key changed. Old ledger.enc can't be read, starting fresh.")
                os.replace(DATA_FILE, DATA_FILE + ".old")
        self._seed()
        self.save()

    def save(self):
        raw = json.dumps({"customers": self.customers, "entries": self.entries}).encode()
        with open(DATA_FILE, "wb") as f:
            f.write(self.fernet.encrypt(raw))

    def reset(self):
        self._seed()
        self.save()

    def balance(self, name):
        return sum(e["amount"] if e["kind"] == "credit" else -e["amount"]
                   for e in self.entries if e["customer"] == name)

    def add(self, name, amount, kind, day):
        e = {"id": uuid.uuid4().hex[:8], "customer": name, "amount": int(amount),
             "kind": kind, "date": day.isoformat(), "ts": datetime.now().isoformat()}
        self.entries.append(e)
        self.save()
        return e

    def last(self):
        return self.entries[-1] if self.entries else None

    def update_last_amount(self, amount):
        self.entries[-1]["amount"] = int(amount)
        self.save()

    def undo_last(self):
        e = self.entries.pop() if self.entries else None
        self.save()
        return e

    def today_credit(self):
        today = date.today().isoformat()
        return sum(e["amount"] for e in self.entries
                   if e["kind"] == "credit" and e["date"] == today)

    def snapshot(self):
        return {
            "customers": [{"name": n, "balance": self.balance(n), "limit": c["limit"],
                           "opted_in": c["opted_in"]} for n, c in self.customers.items()],
            "entries": self.entries[-50:],
            "today_credit": self.today_credit(),
        }