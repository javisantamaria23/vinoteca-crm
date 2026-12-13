"""
Generador de datos INVENTADOS para el CRM de la Vinoteca El Sarmiento.

Crea tres fuentes con defectos introducidos a propósito y lleva la cuenta
exacta de cada defecto, para poder comprobar después si el CRM los detecta.

Uso (desde la raíz del repositorio):
    python3 scripts/generate_data.py

Salidas:
    data/web_orders.csv, data/pos_tickets.csv, data/tasting_signups.csv
    data/ground_truth.csv          -> qué persona real hay detrás de cada fila
    data/defectos_inyectados.md    -> lista exacta de defectos y cuántos hay
    supabase/seed_sources.sql      -> carga de las tres fuentes y de la verdad

Todo es aleatorio pero con semilla fija: ejecutarlo dos veces da lo mismo.
Los emails usan dominios reservados para ejemplos (example.com/.org/.net),
que no pertenecen a nadie. Los teléfonos son números aleatorios.
"""

import csv
import random
import unicodedata
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

SEED = 42
REF_DATE = date(2026, 12, 1)  # "hoy" para el proyecto: los datos llegan hasta el 30/11/2026
rng = random.Random(SEED)

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
SQL_OUT = ROOT / "supabase" / "seed_sources.sql"

# --------------------------------------------------------------------------
# Catálogo (igual que en supabase/schema.sql)
# --------------------------------------------------------------------------
PRODUCTS = {
    "T-001": ("tinto", 7.50), "T-002": ("tinto", 12.90), "T-003": ("tinto", 16.50),
    "T-004": ("tinto", 22.00), "T-005": ("tinto", 28.50), "T-006": ("tinto", 54.00),
    "B-001": ("blanco", 6.90), "B-002": ("blanco", 10.50), "B-003": ("blanco", 17.80),
    "B-004": ("blanco", 24.00), "R-001": ("rosado", 8.90), "R-002": ("rosado", 13.50),
    "E-001": ("espumoso", 11.90), "E-002": ("espumoso", 19.50), "E-003": ("espumoso", 42.00),
    "G-001": ("generoso", 9.80), "G-002": ("generoso", 14.20), "G-003": ("generoso", 48.00),
}
STYLES = ["tinto", "blanco", "rosado", "espumoso", "generoso"]
STYLE_WEIGHTS = [45, 22, 10, 15, 8]

FIRST_NAMES = [
    "María", "José", "Antonio", "Carmen", "Lucía", "Javier", "Ana", "David", "Laura", "Manuel",
    "Marta", "Francisco", "Elena", "Sergio", "Paula", "Andrés", "Raquel", "Álvaro", "Sofía", "Víctor",
    "Inés", "Rubén", "Nuria", "Óscar", "Beatriz", "Iván", "Cristina", "Adrián", "Silvia", "Jesús",
    "Irene", "Alberto", "Rocío", "Héctor", "Noelia", "Ramón", "Pilar", "Joaquín", "Clara", "Íñigo",
    "Amparo", "Vicente", "Begoña", "Fernando", "Lorena", "Germán", "Mónica", "Tomás", "Verónica", "Martín",
]
LAST_NAMES = [
    "García", "Martínez", "López", "Sánchez", "Pérez", "Gómez", "Martín", "Jiménez", "Ruiz", "Hernández",
    "Díaz", "Moreno", "Muñoz", "Álvarez", "Romero", "Navarro", "Torres", "Domínguez", "Gil", "Vázquez",
    "Serrano", "Ramos", "Blanco", "Molina", "Ortega", "Delgado", "Castro", "Ortiz", "Rubio", "Marín",
    "Sanz", "Núñez", "Iglesias", "Medina", "Garrido", "Cortés", "Castillo", "Santos", "Lozano", "Guerrero",
    "Cano", "Prieto", "Méndez", "Cruz", "Calvo", "Gallego", "Vidal", "León", "Márquez", "Peña",
    "Ferrer", "Soler", "Puig", "Llorens", "Pastor", "Climent", "Boix", "Martí", "Ibáñez", "Montesinos",
]
CITIES = ["Valencia"] * 12 + ["Paterna", "Burjassot", "Torrent", "Mislata", "Alboraya", "Godella", "Xirivella"]
DOMAINS = ["example.com", "example.org", "example.net"]

TASTINGS = []  # (nombre, fecha)
_tasting_names = [
    "Cata de Bobal", "Blancos del Atlántico", "Cavas y espumosos", "Monastrell y Alicante",
    "Generosos de Jerez", "Rosados de verano", "Riojas clásicos", "Vinos naturales valencianos",
]
d = date(2024, 2, 15)
i = 0
while d < date(2026, 11, 30):
    TASTINGS.append((_tasting_names[i % len(_tasting_names)], d))
    i += 1
    d = d + timedelta(days=rng.choice([28, 35]))

# --------------------------------------------------------------------------
# Utilidades
# --------------------------------------------------------------------------
def strip_accents(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def slug(s: str) -> str:
    return strip_accents(s).lower().replace(" ", "")


def rand_date(start: date, end: date) -> date:
    if end <= start:
        return start
    return start + timedelta(days=rng.randint(0, (end - start).days))


used_phones = set()


def new_phone() -> str:
    while True:
        p = "6" + "".join(str(rng.randint(0, 9)) for _ in range(8))
        if p not in used_phones:
            used_phones.add(p)
            return p


used_emails = set()


def new_email(first: str, last: str) -> str:
    base_options = [
        f"{slug(first)}.{slug(last)}",
        f"{slug(first)[0]}{slug(last)}",
        f"{slug(first)}{slug(last)}{rng.randint(1, 99)}",
        f"{slug(last)}.{slug(first)}",
    ]
    for _ in range(50):
        e = f"{rng.choice(base_options)}@{rng.choice(DOMAINS)}"
        if e not in used_emails:
            used_emails.add(e)
            return e
        base_options.append(f"{slug(first)}{slug(last)}{rng.randint(100, 999)}")
    raise RuntimeError("no email")


used_cards = set()


def new_card() -> str:
    while True:
        c = "SAR" + str(rng.randint(10000, 99999))
        if c not in used_cards:
            used_cards.add(c)
            return c


def fmt_phone(p: str, defects: Counter, allow_variants=True) -> str:
    """Escribe el teléfono como lo teclearía un humano. Cuenta cada formato."""
    if not allow_variants:
        return p
    style = rng.choices(
        ["plano", "espacios", "prefijo", "prefijo_00", "guiones", "parentesis"],
        weights=[40, 20, 15, 8, 10, 7],
    )[0]
    if style == "plano":
        out = p
    elif style == "espacios":
        out = f"{p[0:3]} {p[3:6]} {p[6:9]}"
    elif style == "prefijo":
        out = f"+34 {p[0:3]} {p[3:6]} {p[6:9]}"
    elif style == "prefijo_00":
        out = f"0034{p}"
    elif style == "guiones":
        out = f"{p[0:3]}-{p[3:6]}-{p[6:9]}"
    else:
        out = f"(+34) {p[0:3]} {p[3:5]} {p[5:7]} {p[7:9]}"
    phone_formats[style] += 1
    return out


def fmt_email(e: str, defects: Counter, p_variant: float) -> str:
    if rng.random() >= p_variant:
        return e
    kind = rng.choice(["mayusculas", "espacios", "ambos"])
    if kind == "mayusculas":
        out = e.capitalize() if rng.random() < 0.5 else e.upper()
    elif kind == "espacios":
        out = f" {e} " if rng.random() < 0.5 else f"{e}  "
    else:
        out = f" {e.upper()}"
    defects["email con mayúsculas o espacios sobrantes"] += 1
    return out


def fmt_name(first: str, last: str, defects: Counter, p_variant: float) -> str:
    name = f"{first} {last}"
    if rng.random() >= p_variant:
        return name
    kind = rng.choice(["mayus_sin_acentos", "minusculas", "sin_acentos", "doble_espacio"])
    if kind == "mayus_sin_acentos":
        out = strip_accents(name).upper()
    elif kind == "minusculas":
        out = name.lower()
    elif kind == "sin_acentos":
        out = strip_accents(name)
    else:
        out = f"{first}  {last} "
    defects["nombre con mayúsculas, sin acentos o con espacios dobles"] += 1
    return out


# --------------------------------------------------------------------------
# 1. Población real (la verdad). Cada persona tiene un person_id oculto.
# --------------------------------------------------------------------------
PROFILES = [
    ("online", 150), ("tienda", 125), ("online+tienda", 65), ("cata", 50),
    ("cata+online", 28), ("cata+tienda", 18), ("cata+online+tienda", 12),
]

persons = []
pid = 0
for profile, n in PROFILES:
    for _ in range(n):
        pid += 1
        first, last = rng.choice(FIRST_NAMES), rng.choice(LAST_NAMES)
        p = {
            "pid": pid, "profile": profile, "first": first, "last": last,
            "city": rng.choice(CITIES), "style": rng.choices(STYLES, STYLE_WEIGHTS)[0],
            "budget": rng.choices(["bajo", "medio", "alto"], [45, 40, 15])[0],
            "email": None, "email2": None, "phone": None, "phone2": None, "card": None,
            "consent": rng.random() < 0.55,
        }
        if "online" in profile or ("cata" in profile and rng.random() < 0.6):
            p["email"] = new_email(first, last)
        if "online" in profile:
            p["online_gives_phone"] = rng.random() < 0.55
        if "tienda" in profile:
            p["card"] = new_card() if rng.random() < 0.7 else None
            # quien no tiene tarjeta suele dar el teléfono para el ticket
            p["store_phone_rate"] = rng.choice([0.0, 0.3, 0.7]) if p["card"] else rng.choice([0.6, 0.9])
        p["phone"] = new_phone()
        persons.append(p)

by_profile = {}
for p in persons:
    by_profile.setdefault(p["profile"], []).append(p)

defects = Counter()
phone_formats = Counter()
notes = []  # casos especiales para la lista de verdad

# Casos especiales -----------------------------------------------------------
online_people = [p for p in persons if "online" in p["profile"]]
rng.shuffle(online_people)

# a) 12 personas que usan dos emails con el mismo teléfono (web)
two_email = [p for p in online_people if p["profile"] == "online"][:12]
for p in two_email:
    p["email2"] = new_email(p["first"], p["last"])
    p["online_gives_phone"] = True
    p["force_min_orders"] = 3
defects["personas con dos emails distintos para el mismo teléfono"] = 12

# b) 4 parejas que comparten email (dos personas reales, un email)
couples = []
pool = [p for p in online_people if p["profile"] == "online" and p not in two_email]
for a in pool[:4]:
    first_b = rng.choice([f for f in FIRST_NAMES if f != a["first"]])
    pid += 1
    b = {
        "pid": pid, "profile": "online", "first": first_b, "last": a["last"], "city": a["city"],
        "style": rng.choices(STYLES, STYLE_WEIGHTS)[0], "budget": "medio",
        "email": a["email"], "email2": None, "phone": new_phone(), "phone2": None, "card": None,
        "consent": a["consent"], "online_gives_phone": False, "shared_email_with": a["pid"],
    }
    persons.append(b)
    couples.append((a["pid"], b["pid"]))
defects["parejas (2 personas reales) que comparten un mismo email"] = 4

# c) 3 personas que a veces usan "+etiqueta" en el email (nombre+vinos@...)
plus_tag = pool[4:7]
for p in plus_tag:
    user, dom = p["email"].split("@")
    p["email_plus"] = f"{user}+vinos@{dom}"
defects["personas que a veces añaden '+vinos' a su email"] = 3

# d) 5 personas que aparecen en catas SIN email y con OTRO móvil, mismo nombre y ciudad
#    (la misma persona, pero sin ningún identificador en común: solo la pasada 4 la ve)
cata_online = [p for p in persons if p["profile"] in ("cata+online", "cata+online+tienda")]
same_person_no_key = cata_online[:5]
for p in same_person_no_key:
    p["tasting_no_email"] = True
    p["phone2"] = new_phone()
    p["tasting_uses_phone2"] = True
defects["personas que en catas no dan email y dan otro móvil (misma persona, sin clave común)"] = 5

# e) 6 homónimos: personas DISTINTAS con mismo nombre y ciudad (no se deben fusionar)
homonyms = []
special = {p["pid"] for p in two_email + plus_tag} | {x for c in couples for x in c}
web_only = [p for p in persons if p["profile"] == "online" and p["pid"] not in special]
for a in web_only[:6]:
    pid += 1
    b = {
        "pid": pid, "profile": "cata", "first": a["first"], "last": a["last"], "city": a["city"],
        "style": rng.choices(STYLES, STYLE_WEIGHTS)[0], "budget": "medio",
        "email": None, "email2": None, "phone": new_phone(), "phone2": None, "card": None,
        "consent": rng.random() < 0.5,
    }
    persons.append(b)
    homonyms.append((a["pid"], b["pid"]))
defects["homónimos: personas distintas con el mismo nombre y ciudad"] = 6

# Actividad: cuándo compra cada persona ---------------------------------------
for p in persons:
    buys = "online" in p["profile"] or "tienda" in p["profile"]
    p["buys"] = buys
    if not buys:
        continue
    status = rng.choices(["activo", "inactivo", "nuevo"], [55, 30, 15])[0]
    if p.get("force_min_orders"):
        status = "activo"
    p["true_status"] = status
    if status == "nuevo":
        n = 1
        dates = [REF_DATE - timedelta(days=rng.choice([rng.randint(20, 60), rng.randint(5, 90)]))]
    else:
        n = max(p.get("force_min_orders", 1), min(12, int(rng.expovariate(1 / 1.8)) + 1))
        if status == "activo":
            last = REF_DATE - timedelta(days=rng.randint(1, 260))
        else:
            last = REF_DATE - timedelta(days=rng.randint(290, 900))
        first_d = max(date(2024, 1, 2), last - timedelta(days=rng.randint(30, 700)))
        dates = sorted({rand_date(first_d, last) for _ in range(n - 1)} | {last})
    p["purchase_dates"] = sorted(dates)


def pick_products(p):
    lines = []
    for _ in range(rng.choices([1, 2, 3], [70, 22, 8])[0]):
        style = p["style"] if rng.random() < 0.65 else rng.choices(STYLES, STYLE_WEIGHTS)[0]
        options = [s for s, (st, pr) in PRODUCTS.items() if st == style]
        if p["budget"] == "bajo":
            options = sorted(options, key=lambda s: PRODUCTS[s][1])[:2]
        elif p["budget"] == "alto":
            options = sorted(options, key=lambda s: PRODUCTS[s][1])[-2:]
        sku = rng.choice(options)
        qty = rng.choices([1, 2, 3, 6], [50, 25, 12, 13])[0]
        lines.append((sku, qty, round(PRODUCTS[sku][1] * qty, 2)))
    return lines


# --------------------------------------------------------------------------
# 2. Fuentes
# --------------------------------------------------------------------------
web_rows, pos_rows, tasting_rows = [], [], []
truth = []  # (source, raw_id, person_id or "")

order_seq, ticket_seq, signup_seq = 10000, 500000, 1000

for p in persons:
    if not p.get("buys"):
        continue
    channels = [c for c in ("online", "tienda") if c in p["profile"]]
    for k, dt in enumerate(p["purchase_dates"]):
        ch = channels[0] if len(channels) == 1 else rng.choice(channels)
        lines = pick_products(p)
        if ch == "online":
            order_seq += 1
            email = p["email"]
            if p.get("email2") and k >= len(p["purchase_dates"]) // 2:
                email = p["email2"]
            if p.get("email_plus") and rng.random() < 0.5:
                email = p["email_plus"]
            phone = p["phone"] if p.get("online_gives_phone") else ""
            optin = "1" if p["consent"] and rng.random() < 0.85 else rng.choice(["0", "0", ""])
            name = fmt_name(p["first"], p["last"], defects, 0.18)
            email_out = fmt_email(email, defects, 0.08)
            phone_out = fmt_phone(phone, defects) if phone else ""
            for ln, (sku, qty, amt) in enumerate(lines, 1):
                web_rows.append({
                    "order_id": f"W{order_seq}", "line_no": str(ln), "customer_email": email_out,
                    "customer_name": name, "phone": phone_out, "ordered_at": dt.isoformat(),
                    "product_sku": sku, "qty": str(qty), "amount_eur": f"{amt:.2f}",
                    "shipping_city": p["city"], "newsletter_optin": optin, "_pid": p["pid"],
                })
        else:
            ticket_seq += 1
            card = p["card"] if p["card"] and rng.random() < 0.9 else ""
            phone = p["phone"] if rng.random() < p["store_phone_rate"] else ""
            phone_out = fmt_phone(phone, defects) if phone else ""
            for ln, (sku, qty, amt) in enumerate(lines, 1):
                pos_rows.append({
                    "ticket_id": f"T{ticket_seq}", "line_no": str(ln), "loyalty_card": card,
                    "phone": phone_out, "sold_at": dt.strftime("%d/%m/%Y"), "product_sku": sku,
                    "qty": str(qty), "amount_eur": f"{amt:.2f}".replace(".", ","), "_pid": p["pid"],
                })

# Tickets de clientes de paso, sin tarjeta ni teléfono (ventas anónimas)
anon_tickets = 70
for _ in range(anon_tickets):
    ticket_seq += 1
    dt = rand_date(date(2024, 1, 2), REF_DATE - timedelta(days=1))
    fake = {"style": rng.choices(STYLES, STYLE_WEIGHTS)[0], "budget": "medio"}
    for ln, (sku, qty, amt) in enumerate(pick_products(fake), 1):
        pos_rows.append({
            "ticket_id": f"T{ticket_seq}", "line_no": str(ln), "loyalty_card": "", "phone": "",
            "sold_at": dt.strftime("%d/%m/%Y"), "product_sku": sku, "qty": str(qty),
            "amount_eur": f"{amt:.2f}".replace(".", ","), "_pid": "",
        })

# Catas
for p in persons:
    if "cata" not in p["profile"]:
        continue
    n = rng.choices([1, 2, 3], [65, 25, 10])[0]
    if p.get("purchase_dates"):
        # quien también compra, suele haber ido a una cata antes de su primera compra
        latest = p["purchase_dates"][0] + timedelta(days=60)
        options = [t for t in TASTINGS if t[1] <= min(latest, REF_DATE)] or TASTINGS[:1]
    else:
        options = TASTINGS
    for tname, tdate in rng.sample(options, min(n, len(options))):
        signup_seq += 1
        signed = tdate - timedelta(days=rng.randint(2, 20))
        email = "" if (p.get("tasting_no_email") or not p["email"]) else fmt_email(p["email"], defects, 0.35)
        mobile = p["phone2"] if p.get("tasting_uses_phone2") else p["phone"]
        consent = rng.choice(["Sí", "si", "X", "TRUE"]) if p["consent"] else rng.choice(["", "", "No"])
        tasting_rows.append({
            "signup_id": f"C{signup_seq}", "full_name": fmt_name(p["first"], p["last"], defects, 0.30),
            "email": email, "mobile": fmt_phone(mobile, defects), "city": p["city"],
            "tasting_name": tname, "tasting_date": tdate.isoformat(),
            "signed_up_on": signed.isoformat(),
            "attended": "1" if (tdate < REF_DATE and rng.random() < 0.78) else "0",
            "consent_checkbox": consent, "_pid": p["pid"],
        })

# --------------------------------------------------------------------------
# 3. Defectos adicionales, contados uno a uno
# --------------------------------------------------------------------------
# Fechas en catas: 10 inscripciones con la fecha en dd/mm/aaaa en lugar de aaaa-mm-dd
for r in rng.sample(tasting_rows, 10):
    y, m, dd = r["signed_up_on"].split("-")
    r["signed_up_on"] = f"{dd}/{m}/{y}"
defects["inscripciones a catas con la fecha en dd/mm/aaaa (el resto en aaaa-mm-dd)"] = 10

# Teléfono escrito en el campo del nombre (8 filas de catas, móvil vacío)
cands = [r for r in tasting_rows if r["mobile"]]
for r in rng.sample(cands, 8):
    r["full_name"] = r["mobile"]
    r["mobile"] = ""
defects["inscripciones con el teléfono escrito en el campo del nombre"] = 8

# Emails inválidos en la web (6 filas de pedidos distintos)
bad_values = ["sin email", "-", "no tengo", "pendiente@", "juan.garcia@example", "@example.com"]
orders = sorted({r["order_id"] for r in web_rows if r["customer_email"] and r["phone"]})
bad_orders = rng.sample(orders, 6)
for oid, bad in zip(bad_orders, bad_values):
    for r in web_rows:
        if r["order_id"] == oid:
            r["customer_email"] = bad
defects["pedidos con un email inválido (texto basura) pero con teléfono"] = 6

# Pedidos sin email (compra como invitado, pero con teléfono): 20 pedidos
orders = sorted({r["order_id"] for r in web_rows if r["phone"] and r["customer_email"]} - set(bad_orders))
for oid in rng.sample(orders, 20):
    for r in web_rows:
        if r["order_id"] == oid:
            r["customer_email"] = ""
defects["pedidos online sin email (con teléfono)"] = 20

# Teléfonos imposibles (5 filas de catas con un número demasiado corto)
cands = [r for r in tasting_rows if r["mobile"]]
for r in rng.sample(cands, 5):
    digits = "".join(ch for ch in r["mobile"] if ch.isdigit())
    r["mobile"] = digits[-9:][:6]
defects["móviles imposibles (demasiado cortos) en catas"] = 5

# Duplicados exactos: 8 líneas web, 5 líneas de ticket, 2 inscripciones
for rows, k in ((web_rows, 8), (pos_rows, 5), (tasting_rows, 2)):
    for r in rng.sample(rows, k):
        rows.append(dict(r))
defects["filas duplicadas exactas (8 web + 5 tienda + 2 catas)"] = 15

# Orden de llegada realista: por fecha
web_rows.sort(key=lambda r: (r["ordered_at"], r["order_id"], r["line_no"]))
pos_rows.sort(key=lambda r: (r["sold_at"][6:] + r["sold_at"][3:5] + r["sold_at"][:2], r["ticket_id"], r["line_no"]))
tasting_rows.sort(key=lambda r: (r["tasting_date"], r["signup_id"]))

# --------------------------------------------------------------------------
# 4. Escribir archivos
# --------------------------------------------------------------------------
DATA.mkdir(exist_ok=True)
SOURCES = [
    ("web_orders", "source_web_orders", web_rows,
     ["order_id", "line_no", "customer_email", "customer_name", "phone", "ordered_at",
      "product_sku", "qty", "amount_eur", "shipping_city", "newsletter_optin"]),
    ("pos_tickets", "source_pos_tickets", pos_rows,
     ["ticket_id", "line_no", "loyalty_card", "phone", "sold_at", "product_sku", "qty", "amount_eur"]),
    ("tasting_signups", "source_tasting_signups", tasting_rows,
     ["signup_id", "full_name", "email", "mobile", "city", "tasting_name", "tasting_date",
      "signed_up_on", "attended", "consent_checkbox"]),
]

for name, _, rows, cols in SOURCES:
    with open(DATA / f"{name}.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(cols)
        for r in rows:
            w.writerow([r[c] for c in cols])
        for raw_id, r in enumerate(rows, 1):
            truth.append((name, raw_id, r["_pid"]))

with open(DATA / "ground_truth.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["source_name", "raw_id", "true_person_id"])
    w.writerows(truth)


def sql_lit(v: str) -> str:
    return "null" if v == "" else "'" + v.replace("'", "''") + "'"


with open(SQL_OUT, "w", encoding="utf-8") as f:
    f.write("-- Carga de las tres fuentes (datos INVENTADOS). Generado por scripts/generate_data.py\n")
    f.write("-- Pegar entero en Supabase -> SQL Editor -> Run. Se puede repetir: vacía y vuelve a cargar.\n")
    f.write("-- Los campos vacíos del CSV se cargan como null.\n\n")
    f.write("truncate source_web_orders, source_pos_tickets, source_tasting_signups restart identity cascade;\n\n")
    for name, table, rows, cols in SOURCES:
        f.write(f"insert into {table} (raw_id, {', '.join(cols)}) values\n")
        f.write(",\n".join(
            "  (" + ", ".join([str(i)] + [sql_lit(r[c]) for c in cols]) + ")"
            for i, r in enumerate(rows, 1)
        ))
        f.write(";\n")
        f.write(f"select setval(pg_get_serial_sequence('{table}', 'raw_id'), {len(rows)});\n\n")
    f.write("-- Verdad oculta: qué persona real hay detrás de cada fila. Solo sirve para EVALUAR\n")
    f.write("-- el CRM (precisión de las fusiones). El CRM nunca la usa para decidir.\n")
    f.write("create table if not exists eval_ground_truth (\n"
            "  source_name text not null, raw_id bigint not null, true_person_id integer,\n"
            "  primary key (source_name, raw_id));\n")
    f.write("alter table eval_ground_truth enable row level security;\n")
    f.write("drop policy if exists \"lectura publica\" on eval_ground_truth;\n")
    f.write("create policy \"lectura publica\" on eval_ground_truth for select to anon, authenticated using (true);\n")
    f.write("grant select on eval_ground_truth to anon, authenticated;\n")
    f.write("truncate eval_ground_truth;\n")
    f.write("insert into eval_ground_truth values\n")
    f.write(",\n".join(f"  ('{s}', {i}, {p if p != '' else 'null'})" for s, i, p in truth))
    f.write(";\n")

# --------------------------------------------------------------------------
# 5. Lista de defectos y cifras de verdad
# --------------------------------------------------------------------------
real_people = {p["pid"] for p in persons}
people_in_sources = {r["_pid"] for _, _, rows, _ in SOURCES for r in rows if r["_pid"] != ""}
anon_lines = sum(1 for r in pos_rows if r["_pid"] == "")
store_no_key = sum(1 for r in pos_rows if r["_pid"] != "" and not r["loyalty_card"] and not r["phone"])
src_by_person = {}
for name, _, rows, _ in SOURCES:
    for r in rows:
        if r["_pid"] != "":
            src_by_person.setdefault(r["_pid"], set()).add(name)
n_multi = sum(1 for s in src_by_person.values() if len(s) > 1)
never_bought = sum(1 for p in persons if not p.get("buys"))

with open(DATA / "defectos_inyectados.md", "w", encoding="utf-8") as f:
    f.write("# Defectos inyectados y cifras de verdad\n\n")
    f.write("Generado por `scripts/generate_data.py` (semilla fija 42). Todos los datos son inventados.\n")
    f.write(f"Fecha de referencia del proyecto (\"hoy\"): {REF_DATE.isoformat()}.\n\n")
    f.write("## Tamaño de las fuentes\n\n")
    f.write("| Fuente | Filas | Unidad |\n|---|---|---|\n")
    f.write(f"| web_orders.csv | {len(web_rows)} | línea de pedido ({len({r['order_id'] for r in web_rows})} pedidos) |\n")
    f.write(f"| pos_tickets.csv | {len(pos_rows)} | línea de ticket ({len({r['ticket_id'] for r in pos_rows})} tickets) |\n")
    f.write(f"| tasting_signups.csv | {len(tasting_rows)} | inscripción a una cata |\n")
    f.write(f"| **Total** | **{len(web_rows) + len(pos_rows) + len(tasting_rows)}** | |\n\n")
    f.write("## La verdad\n\n")
    f.write(f"- Personas reales detrás de los datos: **{len(people_in_sources)}**\n")
    f.write(f"- Personas reales que aparecen en más de una fuente: **{n_multi}**\n")
    f.write(f"- Personas que nunca han comprado (solo catas): **{never_bought}**\n")
    f.write(f"- Líneas de ticket de clientes de paso, sin ninguna identificación: **{anon_lines}** "
            f"(en {anon_tickets} tickets)\n")
    f.write(f"- Líneas de ticket de clientes conocidos que ese día no dieron ni tarjeta ni teléfono: **{store_no_key}** "
            "(también imposibles de atribuir)\n\n")
    f.write("## Defectos inyectados a propósito\n\n| Defecto | Cuántos |\n|---|---|\n")
    for k, v in sorted(defects.items()):
        f.write(f"| {k} | {v} |\n")
    f.write("\n## Formatos que cambian según la fuente (no son errores, pero hay que tratarlos)\n\n")
    f.write("- Teléfonos escritos de " + str(len(phone_formats)) + " formas distintas: "
            + ", ".join(f"{k} ({v})" for k, v in sorted(phone_formats.items())) + ".\n")
    f.write("- Fechas: la web usa `aaaa-mm-dd`; la tienda usa `dd/mm/aaaa`.\n")
    f.write("- Importes: la web usa punto decimal (`12.90`); la tienda usa coma (`12,90`).\n")
    f.write("- Consentimiento: la web usa `1`/`0`/vacío; las catas usan `Sí`, `si`, `X`, `TRUE`, `No` o vacío.\n")
    f.write("- Asistencia a catas: `1`/`0`.\n\n")
    f.write("## Casos concretos (person_id de la verdad)\n\n")
    f.write(f"- Dos emails, un teléfono: {', '.join(str(p['pid']) for p in two_email)}\n")
    f.write(f"- Parejas que comparten email: {', '.join(f'{a} y {b}' for a, b in couples)}\n")
    f.write(f"- Email con +vinos: {', '.join(str(p['pid']) for p in plus_tag)}\n")
    f.write(f"- Misma persona sin clave común (cata sin email, con otro móvil): "
            f"{', '.join(str(p['pid']) for p in same_person_no_key)}\n")
    f.write(f"- Homónimos (personas distintas): {', '.join(f'{a} y {b}' for a, b in homonyms)}\n")

print(f"web={len(web_rows)} pos={len(pos_rows)} catas={len(tasting_rows)} personas={len(people_in_sources)} "
      f"multi={n_multi} anon_lines={anon_lines} store_no_key={store_no_key}")
