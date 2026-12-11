from datetime import timedelta
import secrets, time
from collections import defaultdict
from fastapi import FastAPI, Depends, Request, Response, HTTPException, Header
from fastapi.responses import JSONResponse
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from .config import settings
from .db import get_db
from .models import (
    User,
    Session,
    PublicSession,
    Category,
    Product,
    Flavor,
    Table,
    Visit,
    Order,
    now,
)
from .auth import COOKIE, digest, verify, current_session, password_hash
from .schemas import LoginIn, OrderIn, PayIn, StatusIn, StaffIn, ManualOrderIn, OpenIn, OrderEditIn
from .services import *

import logging
from contextlib import asynccontextmanager

def ensure_schema():
    # 1. Run Alembic upgrade head
    try:
        from alembic.config import Config
        from alembic import command
        from pathlib import Path
        import sys
        backend_dir = Path(__file__).resolve().parent.parent
        if str(backend_dir) not in sys.path:
            sys.path.insert(0, str(backend_dir))
        alembic_ini = backend_dir / "alembic.ini"
        if alembic_ini.exists():
            cfg = Config(str(alembic_ini))
            cfg.set_main_option("script_location", str(backend_dir / "migrations"))
            command.upgrade(cfg, "head")
            logging.info("Alembic schema migrated to head.")
    except Exception as e:
        logging.warning("Alembic auto-upgrade bypassed or failed: %s", e)

    # 2. Resilient direct column verification for products and categories
    try:
        from sqlalchemy import inspect, text
        from .db import engine
        with engine.begin() as conn:
            inspector = inspect(conn)
            cols = [c['name'] for c in inspector.get_columns('products')]
            if 'flavor_options' not in cols:
                conn.execute(text("ALTER TABLE products ADD COLUMN flavor_options JSON NULL"))
                conn.execute(text("UPDATE products SET flavor_options = '[]' WHERE flavor_options IS NULL"))
                logging.info("Added missing column flavor_options to products table.")
            if 'preparation_options' not in cols:
                conn.execute(text("ALTER TABLE products ADD COLUMN preparation_options JSON NULL"))
                conn.execute(text("UPDATE products SET preparation_options = '[]' WHERE preparation_options IS NULL"))
                logging.info("Added missing column preparation_options to products table.")
            if 'in_menu' not in cols:
                conn.execute(text("ALTER TABLE products ADD COLUMN in_menu BOOLEAN NOT NULL DEFAULT 1"))
                conn.execute(text("UPDATE products SET in_menu = 1 WHERE in_menu IS NULL"))
                logging.info("Added missing column in_menu to products table.")
            if 'subcategory' not in cols:
                conn.execute(text("ALTER TABLE products ADD COLUMN subcategory VARCHAR(100) NOT NULL DEFAULT ''"))
                conn.execute(text("UPDATE products SET subcategory = '' WHERE subcategory IS NULL"))
                logging.info("Added missing column subcategory to products table.")
            cat_cols = [c['name'] for c in inspector.get_columns('categories')]
            if 'subcategories' not in cat_cols:
                conn.execute(text("ALTER TABLE categories ADD COLUMN subcategories JSON NULL"))
                logging.info("Added missing column subcategories to categories table.")
            mov_cols = [c['name'] for c in inspector.get_columns('cash_movements')]
            if 'method' not in mov_cols:
                conn.execute(text("ALTER TABLE cash_movements ADD COLUMN method VARCHAR(20) NOT NULL DEFAULT 'efectivo'"))
                logging.info("Added missing column method to cash_movements table.")
            shift_cols = [c['name'] for c in inspector.get_columns('cash_shifts')]
            if 'closed_by_name' not in shift_cols:
                conn.execute(text("ALTER TABLE cash_shifts ADD COLUMN closed_by_name VARCHAR(150) NULL"))
                logging.info("Added missing column closed_by_name to cash_shifts table.")
            if 'opened_by_name' not in shift_cols:
                conn.execute(text("ALTER TABLE cash_shifts ADD COLUMN opened_by_name VARCHAR(150) NULL"))
                logging.info("Added missing column opened_by_name to cash_shifts table.")
            if 'shift_type' not in shift_cols:
                conn.execute(text("ALTER TABLE cash_shifts ADD COLUMN shift_type VARCHAR(50) NULL DEFAULT 'T. Mañana'"))
                logging.info("Added missing column shift_type to cash_shifts table.")
            order_cols = [c['name'] for c in inspector.get_columns('orders')]
            if 'seen_at' not in order_cols:
                conn.execute(text("ALTER TABLE orders ADD COLUMN seen_at DATETIME NULL"))
                conn.execute(text("UPDATE orders SET seen_at = created_at WHERE seen_at IS NULL"))
                logging.info("Added missing column seen_at to orders table.")
            from .models import QrEvent
            QrEvent.__table__.create(bind=conn, checkfirst=True)
    except Exception as e:
        logging.error("Fallback schema check failed: %s", e)

    # 3. Initial catalog seed and default admin user when starting on a fresh database
    try:
        import os
        from .db import SessionLocal
        from .cli import seed
        with SessionLocal() as db:
            if not db.scalar(select(Table.number).limit(1)):
                seed(db)
                logging.info("Initial NaniFer catalog and 15 tables seeded.")
            admin_user = os.environ.get("ADMIN_DEFAULT_USER", "administrador").strip()
            admin_pass = os.environ.get("ADMIN_DEFAULT_PASSWORD", "").strip()
            if admin_user and admin_pass and not db.scalar(select(User).where(User.username == admin_user)):
                db.add(
                    User(
                        id=uid(),
                        username=admin_user,
                        name="Administrador",
                        role="admin",
                        password_hash=password_hash(admin_pass),
                    )
                )
                db.commit()
                logging.info("Default admin user '%s' created.", admin_user)

            from sqlalchemy import func
            staff_user = os.environ.get("STAFF_DEFAULT_USER", "mozas").strip()
            staff_pass = os.environ.get("STAFF_DEFAULT_PASSWORD", "mozas123").strip()
            if staff_user and staff_pass and not db.scalar(select(User).where(func.lower(User.username) == staff_user.lower())):
                db.add(
                    User(
                        id=uid(),
                        username=staff_user,
                        name="Mozas",
                        role="staff",
                        active=True,
                        password_hash=password_hash(staff_pass),
                    )
                )
                db.commit()
                logging.info("Default staff user '%s' created.", staff_user)

            # 4. Ensure Sin TACC category and initial offerings
            try:
                cat_sintacc = db.scalar(select(Category).where(Category.name == "Sin TACC"))
                if not cat_sintacc:
                    cat_sintacc = Category(
                        id=uid(),
                        name="Sin TACC",
                        stock_area="other",
                        image="/menu/sintacc.jpg",
                        sort_order=8,
                        public_visible=True,
                        note="Opciones libres de gluten aptas para celíacos",
                    )
                    db.add(cat_sintacc)
                    db.flush()
                elif not cat_sintacc.image:
                    cat_sintacc.image = "/menu/sintacc.jpg"
                    db.flush()

                sintacc_items = [
                    ("Pizza individual", "Cuatro porciones", Decimal("9000.00"), "/menu/pizza.webp", []),
                    ("Empanadas jamón y queso", "Por unidad", Decimal("3000.00"), "/menu/sintacc.jpg", []),
                    ("Tarta individual", "Jamón y queso | calabaza | verdura", Decimal("7500.00"), "/menu/sintacc.jpg", ["Jamón y queso", "Calabaza", "Verdura"]),
                    ("Tostada", "Porción de tostadas sin gluten", Decimal("1500.00"), "/menu/sintacc.jpg", []),
                    ("Alfajor chocolate negro", "Bañado en chocolate negro", Decimal("5000.00"), "/menu/sintacc.jpg", []),
                    ("Alfajor chocolate blanco", "Bañado en chocolate blanco", Decimal("5000.00"), "/menu/sintacc.jpg", []),
                    ("Alfajor almendra", "Con harina de almendras y dulce de leche", Decimal("3500.00"), "/menu/sintacc.jpg", []),
                    ("Alfajor con chips", "Masa con chips de chocolate", Decimal("3500.00"), "/menu/sintacc.jpg", []),
                    ("Cookies", "Red velvet | limón, arándanos y chips", Decimal("4500.00"), "/menu/sintacc.jpg", ["Red velvet", "Limón, arándanos y chips"]),
                    ("Pepas", "Membrillo | dulce de leche", Decimal("2500.00"), "/menu/sintacc.jpg", ["Membrillo", "Dulce de leche"]),
                    ("Tarta dulce porción", "Consultar variedades disponibles", Decimal("6500.00"), "/menu/tortas.webp", []),
                ]

                for idx, (p_name, p_desc, p_price, p_img, p_flavors) in enumerate(sintacc_items):
                    existing = db.scalar(select(Product).where(Product.category_id == cat_sintacc.id, Product.name == p_name, Product.archived == False))
                    if not existing:
                        db.add(Product(
                            id=uid(),
                            category_id=cat_sintacc.id,
                            name=p_name,
                            description=p_desc,
                            price=p_price,
                            available=True,
                            in_menu=True,
                            sort_order=idx,
                            image=p_img,
                            flavor_options=p_flavors,
                            public_categories=[],
                            sizes=[],
                            extras=[],
                            cone_links={},
                            combo_config={},
                        ))
                db.commit()
            except Exception as ex:
                logging.warning("Sin TACC auto-seed check bypassed: %s", ex)

            # 5. Default subcategories for Comidas
            try:
                cat_comidas = db.scalar(select(Category).where(Category.name == "Comidas"))
                if cat_comidas:
                    if not cat_comidas.subcategories:
                        cat_comidas.subcategories = [
                            "Pizzas",
                            "Empanadas",
                            "Cazuelas",
                            "Picadas y Papas",
                            "Sin TACC",
                            "Tostados y Minutas",
                        ]
                        db.flush()
                    for p in db.scalars(select(Product).where(Product.category_id == cat_comidas.id)):
                        if not p.subcategory:
                            pn = p.name.lower()
                            if "pizza" in pn:
                                p.subcategory = "Pizzas"
                            elif "empanad" in pn:
                                p.subcategory = "Empanadas"
                            elif "cazuela" in pn:
                                p.subcategory = "Cazuelas"
                            elif "picada" in pn or "papa" in pn:
                                p.subcategory = "Picadas y Papas"
                            elif "tacc" in pn:
                                p.subcategory = "Sin TACC"
                            elif "tostad" in pn:
                                p.subcategory = "Tostados y Minutas"
                    db.commit()
            except Exception as ex:
                logging.warning("Comidas subcategories seed bypassed: %s", ex)

            # 5b. Default subcategories for Meriendas/Desayunos and Combos
            try:
                cat_desayunos = db.scalar(select(Category).where(Category.name.ilike("%merienda%") | Category.name.ilike("%desayun%")))
                for p in db.scalars(select(Product).where(Product.archived == False)):
                    if not p.subcategory:
                        pn = (p.name or "").lower()
                        is_combo = bool(p.combo_config and p.combo_config.get("is_combo")) or ("combo" in pn)
                        if is_combo:
                            p.subcategory = "Combos & Promos"
                        elif cat_desayunos and p.category_id == cat_desayunos.id:
                            if any(w in pn for w in ("tostad", "medialuna", "criollo", "canela", "palta", "sandwich", "sándwich", "chipa", "chipá")):
                                p.subcategory = "Para acompañar"
                            elif any(w in pn for w in ("torta", "brownie", "cheesecake", "alfajor", "budin", "budín", "tarta", "dulce")):
                                p.subcategory = "Algo dulce"
                            elif any(w in pn for w in ("café", "cafe", "cortado", "lagrima", "lágrima", "submarino", "capuchino", "latte")):
                                p.subcategory = "Infusiones"
                db.commit()
            except Exception as ex:
                logging.warning("Meriendas/Combos subcategories seed bypassed: %s", ex)

            from .services import ensure_recarga_virtual
            ensure_recarga_virtual(db)

            # Licuados preparation & flavor options seed check (excluding combos like "Combo Tradicional: Licuado y Tostado")
            try:
                for lic in db.scalars(select(Product).where(Product.name.ilike("%licuado%"))):
                    is_combo_lic = bool(lic.combo_config and lic.combo_config.get("is_combo")) or ("combo" in (lic.name or "").lower())
                    if is_combo_lic:
                        if lic.flavor_options or getattr(lic, "preparation_options", None):
                            lic.flavor_options = []
                            lic.preparation_options = []
                        continue
                    if not lic.flavor_options:
                        lic.flavor_options = ["Banana", "Frutilla", "Durazno", "Mixto"]
                    if not getattr(lic, "preparation_options", None):
                        lic.preparation_options = ["Con leche", "Con agua"]
                db.commit()
            except Exception as ex:
                logging.warning("Licuado seed bypassed: %s", ex)
    except Exception as e:
        logging.error("Initial seed/user check failed: %s", e)

@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_schema()
    yield

app = FastAPI(title="NaniFer POS", version="0.2.0", lifespan=lifespan)
ensure_schema()
login_attempts = defaultdict(list)
DUMMY_HASH = password_hash(secrets.token_urlsafe(24))


@app.middleware("http")
async def browser_guard(request, call_next):
    # Custom header + no cross-origin CORS prevents cross-site form submissions.
    if (
        request.method not in ("GET", "HEAD", "OPTIONS")
        and request.headers.get("X-Requested-With") != "NaniFer"
    ):
        return JSONResponse(
            status_code=403, content={"detail": "Solicitud no autorizada."}
        )
    if request.method == "POST" and request.url.path.startswith("/api/public/") and not request.url.path.startswith('/api/public/qr/'):
        return JSONResponse(status_code=403, content={"detail": "El menú es solo de consulta. Para pedir, llamá a la moza."})
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.exception_handler(SQLAlchemyError)
async def db_error(request, exc):
    logging.exception("Database error occurred on %s: %s", request.url.path, exc)
    return JSONResponse(
        status_code=503,
        content={
            "detail": "No se pudo guardar o consultar la información. Revisá la conexión e intentá nuevamente con la misma operación."
        },
    )


@app.get("/api/health")
def health(db=Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "mysql"}


@app.get("/api/catalog")
def catalog(db=Depends(get_db), auth=Depends(current_session)):
    categories = list(db.scalars(select(Category).order_by(Category.id)))
    names = {c.id: c.name for c in categories}
    from .models import StockItem
    from .stock_accounting import catalog_availability, availability_reason
    stock = {r.id:r for r in db.scalars(select(StockItem))}
    return {
        "categories": [c.name for c in categories],
        "products": [
            {
                "id": p.id,
                "name": p.name,
                "description": p.description,
                "category": names[p.category_id],
                "subcategory": p.subcategory or "",
                "price": float(p.price),
                "pricePending": p.price_pending,
                "publicCategories": p.public_categories,
                "available": catalog_availability(p, stock)[0] and not p.price_pending,
                "availabilityReason": availability_reason(p, stock),
                "emoji": p.emoji,
                "image": p.image,
                "sizes": catalog_availability(p, stock)[1],
                "extras": p.extras,
                "flavorOptions": p.flavor_options or [],
                "preparationOptions": getattr(p, "preparation_options", None) or [],
                "comboConfig": p.combo_config or {},
                "inMenu": p.in_menu,
                "order": p.sort_order,
            }
            for p in db.scalars(select(Product).where(Product.archived == False).order_by(Product.sort_order, Product.name, Product.id))
        ],
        "flavors": [
            {"name": f.name, "available": f.available}
            for f in db.scalars(select(Flavor).order_by(Flavor.id))
        ],
    }


@app.post("/api/auth/login")
def login(data: LoginIn, request: Request, response: Response, db=Depends(get_db)):
    ip = request.client.host
    cutoff = time.monotonic() - 60
    for old in list(login_attempts):
        login_attempts[old] = [t for t in login_attempts[old] if t > cutoff]
        if not login_attempts[old]:
            del login_attempts[old]
    if len(login_attempts[ip]) >= 10:
        fail("Demasiados intentos. Esperá un minuto.", 429)
    login_attempts[ip].append(time.monotonic())
    from sqlalchemy import func
    clean_username = data.username.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.username) == clean_username))
    valid = verify(data.password, user.password_hash if user else DUMMY_HASH)
    if not valid or not user or not user.active or user.role not in ("staff", "admin"):
        fail("Usuario o contraseña incorrectos.", 401)
    token = secrets.token_urlsafe(32)
    csrf = secrets.token_urlsafe(32)
    db.add(
        Session(
            token_hash=digest(token),
            user_id=user.id,
            csrf=csrf,
            expires_at=now() + timedelta(hours=settings.session_hours),
        )
    )
    db.commit()
    response.set_cookie(
        COOKIE,
        token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        path="/api",
        max_age=settings.session_hours * 3600,
    )
    return {"user": {"id": user.id, "username": user.username, "name": user.name, "role": user.role, "permissions": permissions(user)}, "csrf": csrf}


@app.get("/api/auth/me")
def me(auth=Depends(current_session)):
    user, session = auth
    return {
        "user": {"id": user.id, "username": user.username, "name": user.name, "role": user.role, "permissions": permissions(user)},
        "csrf": session.csrf,
    }


@app.post("/api/auth/logout")
def logout(response: Response, auth=Depends(current_session), db=Depends(get_db)):
    db.delete(auth[1])
    db.commit()
    response.delete_cookie(COOKIE, path="/api")
    return {"ok": True}


@app.get("/api/state")
def state(auth=Depends(current_session), db=Depends(get_db)):
    # Include closed visits with undelivered orders defensively; normal close forbids these.
    visits = list(
        db.scalars(
            select(Visit).where(
                (Visit.closed_at == None)
                | (
                    Visit.id.in_(
                        select(Order.visit_id).where(Order.status != "entregado")
                    )
                )
            )
        )
    )
    result = state_for(db, visits, True)
    result["reservations"] = pending_reservations(db)
    from .public_orders import pending_calls
    result['calls'] = pending_calls(db)
    result["calendarToday"] = calendar_today().isoformat()
    from .models import Payment

    payments_query = select(Payment)
    if auth[0].role != "admin":
        from .business_day import period
        _, _, lower, upper = period(None, None, "staff")
        payments_query = payments_query.where(Payment.created_at >= lower, Payment.created_at < upper)
    result["payments"] = [
        {
            "id": p.id,
            "accountId": p.visit_id,
            "table": db.get(Visit, p.visit_id).table_number,
            "total": float(p.amount),
            "method": p.method,
            "createdAt": iso(p.created_at),
        }
        for p in db.scalars(
            payments_query.order_by(Payment.created_at.desc()).limit(20)
        )
    ][::-1]

    from sqlalchemy import case
    result["tables"] = [
        {
            "number": t.number,
            "sector": t.sector,
            "displayNumber": t.display_number,
            "name": t.name or (f"Mesa {t.display_number}" + (" (Afuera)" if t.sector == "afuera" else "")),
            "active": t.active,
        }
        for t in db.scalars(
            select(Table).where(Table.active == True).order_by(
                case((Table.sector == "salon", 0), else_=1),
                Table.display_number
            )
        )
    ]
    return result


def find_active_visit_for_table(db, number: int):
    visit = db.scalar(select(Visit).where(Visit.active_table == number))
    if visit:
        return visit
    for active in db.scalars(select(Visit).where(Visit.active_table != None, Visit.closed_at == None)):
        if active.joined_tables and number in active.joined_tables:
            return active
    return None


def open_table(db, number, user=None):
    lock_table(db, number)
    visit = find_active_visit_for_table(db, number)
    if not visit:
        visit = Visit(
            id=uid(),
            table_number=number,
            active_table=number,
            waitress_id=user.id if user else None,
            public_token_hash=digest(secrets.token_urlsafe(32)),
            joined_tables=[],
        )
        db.add(visit)
        db.flush()
    return visit


@app.post("/api/tables/{number}/open")
def open_internal(number: int, data: OpenIn = OpenIn(), auth=Depends(current_session), db=Depends(get_db)):
    lock_table(db, number)
    if not find_active_visit_for_table(db, number):
        check_reservation(db, number, data.reservationAcknowledgment)
    visit = open_table(db, number, auth[0])
    db.commit()
    return {"id": visit.id}


@app.post("/api/visits/{id}/orders")
def internal_order(
    id: str,
    data: ManualOrderIn,
    key: str = Header(alias="Idempotency-Key"),
    auth=Depends(current_session),
    db=Depends(get_db),
):
    visit = lock_visit(db, id)
    if visit.table_number is None:
        fail("Cada compra de Mostrador es independiente. Iniciá otra compra.")
    result = once(
        db, key, "order:" + id, data.model_dump(),
        lambda: make_order(db, visit, data, origin="manual", user=auth[0], delivered=not data.needsPreparation)
    )
    db.commit()
    return result


@app.post("/api/visits/{id}/payments")
def pay(
    id: str,
    data: PayIn,
    key: str = Header(alias="Idempotency-Key"),
    auth=Depends(current_session),
    db=Depends(get_db),
):
    visit = lock_visit(db, id)
    result = once(
        db,
        key,
        "pay:" + id,
        data.model_dump(mode="json"),
        lambda: make_payment(db, visit, data, auth[0]),
    )
    db.commit()
    return result


@app.post("/api/visits/{id}/close")
def close(id: str, auth=Depends(current_session), db=Depends(get_db)):
    visit = lock_visit(db, id)
    result = close_visit(db, visit)
    db.commit()
    return result


@app.put("/api/visits/{id}/staff")
def assign(id: str, data: StaffIn, auth=Depends(current_session), db=Depends(get_db)):
    visit = lock_visit(db, id)
    require_open(visit)
    user = db.get(User, data.userId)
    if not user or not user.active or user.role not in ("staff", "admin"):
        fail("Responsable inválido.", 422)
    visit.waitress_id = user.id
    db.commit()
    return {"ok": True}


@app.post("/api/orders/{id}/advance")
def advance(id: str, data: StatusIn, auth=Depends(current_session), db=Depends(get_db)):
    order = db.get(Order, id)
    if not order:
        fail("Pedido inexistente.", 404)
    lock_visit(db, order.visit_id)
    db.refresh(order)
    if not order.seen_at:
        order.seen_at = now()
    if order.status == data.expectedStatus and order.status != STATUSES[-1]:
        order.status = 'entregado' if order.origin=='qr' and order.status=='en preparación' else STATUSES[STATUSES.index(order.status) + 1]
    db.flush()
    visit = db.get(Visit, order.visit_id)
    if visit.table_number is None and order.status == "entregado":
        close_visit(db, visit)
    db.commit()
    return {"id": order.id, "status": order.status}


@app.post("/api/orders/{id}/deliver")
def deliver_order(id: str, auth=Depends(current_session), db=Depends(get_db)):
    order = db.get(Order, id)
    if not order:
        fail("Pedido inexistente.", 404)
    lock_visit(db, order.visit_id)
    order.status = "entregado"
    if not order.seen_at:
        order.seen_at = now()
    db.flush()
    visit = db.get(Visit, order.visit_id)
    if visit.table_number is None and not db.scalar(
        select(Order.id).where(Order.visit_id == visit.id, Order.status != "entregado").limit(1)
    ):
        close_visit(db, visit)
    db.commit()
    return {"id": order.id, "status": order.status}


@app.post("/api/visits/{id}/deliver-all")
def deliver_all(id: str, auth=Depends(current_session), db=Depends(get_db)):
    visit = lock_visit(db, id)
    current_time = now()
    for order in db.scalars(select(Order).where(Order.visit_id == id, Order.status != "entregado")):
        order.status = "entregado"
        if not order.seen_at:
            order.seen_at = current_time
    db.commit()
    return {"ok": True}


@app.post("/api/visits/{id}/ack-orders")
def ack_visit_orders(id: str, auth=Depends(current_session), db=Depends(get_db)):
    visit = db.get(Visit, id)
    if not visit:
        fail("Visita inexistente.", 404)
    current_time = now()
    updated = 0
    for order in db.scalars(select(Order).where(Order.visit_id == id, Order.seen_at == None)):
        order.seen_at = current_time
        updated += 1
    if updated > 0:
        db.commit()
    return {"ok": True, "acknowledged": updated}


@app.put("/api/orders/{id}")
def modify_order(
    id: str,
    data: OrderEditIn,
    auth=Depends(current_session),
    db=Depends(get_db),
):
    if auth[0].role not in ("staff", "admin"):
        fail("Solo el personal o administrador puede modificar consumos.", 403)
    order = db.get(Order, id)
    if not order:
        fail("Pedido inexistente.", 404)
    result = edit_order(db, order, data, auth[0])
    db.commit()
    return result


@app.delete("/api/orders/{id}")
def remove_order(
    id: str,
    auth=Depends(current_session),
    db=Depends(get_db),
):
    if auth[0].role not in ("staff", "admin"):
        fail("Solo el personal o administrador puede anular consumos.", 403)
    order = db.get(Order, id)
    if not order:
        fail("Pedido inexistente.", 404)
    result = cancel_order(db, order, auth[0])
    db.commit()
    return result


@app.delete("/api/orders/{id}/items/{item_id}")
def remove_order_item(
    id: str,
    item_id: str,
    auth=Depends(current_session),
    db=Depends(get_db),
):
    if auth[0].role not in ("staff", "admin"):
        fail("Solo el personal o administrador puede eliminar productos de un consumo.", 403)
    order = db.get(Order, id)
    if not order:
        fail("Pedido inexistente.", 404)
    result = delete_order_item(db, order, item_id, auth[0])
    db.commit()
    return result


def public_visit(db, request, number):
    token = request.cookies.get("nf_table_" + str(number), "")
    session = db.get(PublicSession, digest(token)) if token else None
    visit = (
        db.get(Visit, session.visit_id)
        if session and session.expires_at > now()
        else None
    )
    return (
        visit
        if visit and visit.table_number == number and not visit.closed_at
        else None
    )


@app.get("/api/public/mesa/{number}")
def public_state(number: int, request: Request, db=Depends(get_db)):
    t = db.get(Table, number)
    if not t or not t.active:
        fail("Mesa inexistente.", 404)
    return {"table": number}


@app.post("/api/public/mesa/{number}/join")
def join(number: int, request: Request, response: Response, db=Depends(get_db)):
    fail("El menú es solo de consulta. Para pedir, llamá a la moza.", 403)
    visit = open_table(db, number)
    token = secrets.token_urlsafe(32)
    db.add(
        PublicSession(
            token_hash=digest(token),
            visit_id=visit.id,
            expires_at=now() + timedelta(hours=12),
        )
    )
    db.commit()
    response.set_cookie(
        "nf_table_" + str(number),
        token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        path="/api/public/mesa/" + str(number),
        max_age=43200,
    )
    return {"id": visit.id}


@app.post("/api/public/mesa/{number}/orders")
def public_order(
    number: int,
    data: OrderIn,
    request: Request,
    key: str = Header(alias="Idempotency-Key"),
    db=Depends(get_db),
):
    fail("El menú es solo de consulta. Para pedir, llamá a la moza.", 403)
    visit = public_visit(db, request, number)
    if not visit:
        fail("La visita terminó o venció. Iniciá una nueva visita.", 409)
    visit = lock_visit(db, visit.id)
    result = once(
        db,
        key,
        "order:" + visit.id,
        data.model_dump(),
        lambda: make_order(db, visit, data),
    )
    db.commit()
    return result

from .sales import router as sales_router
app.include_router(sales_router)

from .attention import router as attention_router, permissions, pending_reservations, calendar_today, check_reservation
app.include_router(attention_router)

from .stock import router as stock_router
app.include_router(stock_router)
from .public_orders import router as public_orders_router
app.include_router(public_orders_router)

from .menu_catalog import router as menu_router
app.include_router(menu_router)

from .cash_drawer import router as cash_drawer_router
app.include_router(cash_drawer_router)

from .users import router as users_router
app.include_router(users_router)

@app.get("/menu/{filename}")
def serve_root_menu_image(filename: str):
    import re
    from fastapi.responses import FileResponse
    from pathlib import Path
    
    if not re.fullmatch(r"[a-zA-Z0-9_-]+\.(webp|jpg|jpeg|png)", filename):
        raise HTTPException(status_code=400, detail="Nombre de archivo inválido.")
    
    backend_dir = Path(__file__).resolve().parent.parent
    repo_root = backend_dir.parent
    
    for candidate in [
        backend_dir / "uploads" / "menu" / filename,
        repo_root / "frontend" / "public" / "menu" / filename,
        repo_root / "frontend" / "dist" / "menu" / filename,
    ]:
        if candidate.is_file():
            media = "image/webp" if filename.endswith(".webp") else "image/jpeg" if filename.endswith((".jpg", ".jpeg")) else "image/png"
            return FileResponse(
                path=candidate,
                media_type=media,
                headers={"Cache-Control": "public, max-age=31536000"}
            )
    raise HTTPException(status_code=404, detail="Imagen no encontrada.")

