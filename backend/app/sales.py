from datetime import date, timedelta, UTC
from decimal import Decimal
from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import Field, field_validator
from sqlalchemy import select, func
from .auth import current_session
from .db import get_db
from .models import Sale, SaleCorrection, Payment, Product, Visit, Order, OrderItem, Table, AttentionCall, QrEvent
from .schemas import StrictModel
from .services import once, uid, fail
from .business_day import business_day, period, local_iso, period_labels, ZONE

router = APIRouter(prefix='/api/sales', tags=['Ventas'])


class CorrectLine(StrictModel):
    id: str
    productId: str
    quantity: int = Field(ge=0, le=999, strict=True)
    returnToStock: bool | None = None
    size: str = ""
    unitPrice: Decimal = Field(ge=0, max_digits=12, decimal_places=2)


class CorrectionIn(StrictModel):
    expectedVersion: int = Field(ge=0)
    reason: str = Field(min_length=3, max_length=500)
    items: list[CorrectLine] = Field(min_length=1, max_length=2000)

    @field_validator('reason')
    @classmethod
    def reason_not_blank(cls, value):
        if len(value.strip()) < 3:
            raise ValueError('Escribí el motivo de la corrección.')
        return value.strip()


def admin(auth):
    if auth[0].role != 'admin':
        fail('Solo el administrador puede realizar esta operación.', 403)


def report(db, user, start=None, end=None, sale_id=None, last=None):
    # One SQL statement: sale totals and complete history come from one consistent
    # MySQL statement snapshot, including while another administrator corrects.
    if sale_id:
        filters = [Sale.id == sale_id]
    else:
        start,end,lower,upper = period(start,end,user.role,last)
        filters = [Payment.created_at >= lower, Payment.created_at < upper]
    rows=db.execute(select(Sale,Payment,Visit.table_number,SaleCorrection)
        .join(Payment,Payment.id==Sale.id).join(Visit,Visit.id==Payment.visit_id)
        .outerjoin(SaleCorrection,SaleCorrection.sale_id==Sale.id)
        .where(*filters).order_by(Payment.created_at.desc(),Sale.id,SaleCorrection.version)).all()
    sales={}
    for s,p,table,c in rows:
        day=business_day(p.created_at)
        if user.role != 'admin' and day != business_day():
            fail('El personal solo puede consultar la jornada actual.',403)
        if s.id not in sales:
            sales[s.id]=dict(id=s.id,number=s.number,visitId=p.visit_id,table=table,day=str(day),createdAt=local_iso(p.created_at),
                cashier=s.cashier_name,method=p.method,splits=p.splits or [],paid=str(p.amount),originalTotal=str(p.amount),
                total=str(s.current_total),difference=str(s.current_total-p.amount),version=s.version,
                items=s.current_items,originalItems=s.original_items,corrections=[])
        if c:
            sales[s.id]['corrections'].append(dict(id=c.id,version=c.version,createdAt=local_iso(c.created_at),
                administrator=c.administrator,reason=c.reason,before=c.before,after=c.after))
    if sale_id:
        if not sales: fail('Venta inexistente.',404)
        return next(iter(sales.values()))
    from datetime import timedelta
    daily={str(start+timedelta(days=i)):dict(day=str(start+timedelta(days=i)),total=Decimal(0),paid=Decimal(0),count=0)
           for i in range((end-start).days+1)}
    for s in sales.values():
        d=daily[s['day']];d['total']+=Decimal(s['total']);d['paid']+=Decimal(s['paid']);d['count']+=1
    total=sum((d['total'] for d in daily.values()),Decimal(0))
    paid=sum((d['paid'] for d in daily.values()),Decimal(0))
    title, note = period_labels(start, end)
    return dict(periodTitle=title,periodNote=note,correctedCount=sum(s['version'] > 0 for s in sales.values()),
                start=str(start),end=str(end),today=str(business_day()),total=str(total),paid=str(paid),
                difference=str(total-paid),count=len(sales),sales=list(sales.values()),
                days=[{**d,'total':str(d['total']),'paid':str(d['paid'])} for d in daily.values()])


@router.get('')
def list_sales(start: date | None=None,end: date | None=None,last: int | None=None,auth=Depends(current_session),db=Depends(get_db)):
    admin(auth)
    return report(db,auth[0],start,end,last=last)


@router.get('/export.pdf')
def export(start: date | None=None,end: date | None=None,last: int | None=None,auth=Depends(current_session),db=Depends(get_db)):
    admin(auth)
    data=report(db,auth[0],start,end,last=last)
    from .sales_pdf import build_pdf
    return Response(build_pdf(data),media_type='application/pdf',headers={
        'Content-Disposition':f'attachment; filename="NaniFer-ventas-{data["start"]}-{data["end"]}.pdf"'})


def _shift_bucket(dt_utc):
    local_dt = dt_utc.replace(tzinfo=UTC).astimezone(ZONE)
    h = local_dt.hour
    if 6 <= h < 13:
        return "Mañana (06–13h)"
    if 13 <= h < 17:
        return "Siesta (13–17h)"
    if 17 <= h < 21:
        return "Tarde (17–21h)"
    return "Noche (21–06h)"


@router.get('/strategic')
def strategic_report(start: date | None=None, end: date | None=None, last: int | None=None, auth=Depends(current_session), db=Depends(get_db)):
    admin(auth)
    start, end, lower, upper = period(start, end, 'admin', last)
    title, note = period_labels(start, end)

    # Tables metadata
    tables_map = {
        t.number: {
            "number": t.number,
            "sector": t.sector or "salon",
            "displayNumber": t.display_number or t.number,
            "name": t.name or (f"Mesa {t.display_number or t.number}" + (" (Afuera)" if t.sector == "afuera" else "")),
        }
        for t in db.scalars(select(Table))
    }

    # 1. QR Events (scans, categories, cart_add)
    events = list(
        db.scalars(
            select(QrEvent).where(QrEvent.created_at >= lower, QrEvent.created_at < upper)
        )
    )

    # 2. Orders in period with their total value and visit table
    order_rows = db.execute(
        select(
            Order.id,
            Order.origin,
            Order.visit_id,
            Order.device_hash,
            Order.created_at,
            Visit.table_number,
            func.coalesce(func.sum(OrderItem.quantity * OrderItem.unit_price), 0).label("order_total"),
        )
        .join(Visit, Visit.id == Order.visit_id)
        .outerjoin(OrderItem, OrderItem.order_id == Order.id)
        .where(Order.created_at >= lower, Order.created_at < upper)
        .group_by(Order.id, Order.origin, Order.visit_id, Order.device_hash, Order.created_at, Visit.table_number)
    ).all()

    # 3. Attention calls from QR in period
    calls = list(
        db.scalars(
            select(AttentionCall).where(AttentionCall.created_at >= lower, AttentionCall.created_at < upper)
        )
    )

    # Daily map initialized for every day in range
    daily_map = {
        str(start + timedelta(days=i)): {
            "day": str(start + timedelta(days=i)),
            "scans": 0,
            "cartAdds": 0,
            "qrOrders": 0,
            "salonOrders": 0,
            "calls": 0,
            "qrRevenue": Decimal(0),
            "salonRevenue": Decimal(0),
        }
        for i in range((end - start).days + 1)
    }

    shift_names = ["Mañana (06–13h)", "Siesta (13–17h)", "Tarde (17–21h)", "Noche (21–06h)"]
    shifts_map = {
        sn: {"name": sn, "scans": 0, "qrOrders": 0, "salonOrders": 0, "calls": 0}
        for sn in shift_names
    }

    sectors_map = {
        "salon": {"sector": "salon", "label": "Salón (Adentro)", "scans": 0, "qrOrders": 0, "salonOrders": 0, "calls": 0},
        "afuera": {"sector": "afuera", "label": "Afuera (Exterior)", "scans": 0, "qrOrders": 0, "salonOrders": 0, "calls": 0},
    }

    table_stats = {}
    def get_tstat(tnum):
        if tnum not in table_stats:
            meta = tables_map.get(tnum, {"number": tnum, "sector": "salon", "name": f"Mesa {tnum}"})
            table_stats[tnum] = {
                "table": tnum,
                "name": meta["name"],
                "sector": meta["sector"],
                "scans": 0,
                "qrOrders": 0,
                "salonOrders": 0,
                "calls": 0,
            }
        return table_stats[tnum]

    category_views = {}
    scan_devices = set()
    cart_add_devices = set()
    scan_sessions = 0
    cart_add_sessions = 0

    for ev in events:
        d_key = str(business_day(ev.created_at))
        s_key = _shift_bucket(ev.created_at)
        t_meta = tables_map.get(ev.table_number, {"sector": "salon"})
        sec_key = "afuera" if t_meta["sector"] == "afuera" else "salon"

        if ev.event_type == "scan":
            scan_sessions += 1
            scan_devices.add(ev.device_hash)
            if d_key in daily_map:
                daily_map[d_key]["scans"] += 1
            shifts_map[s_key]["scans"] += 1
            sectors_map[sec_key]["scans"] += 1
            get_tstat(ev.table_number)["scans"] += 1
        elif ev.event_type == "cart_add":
            cart_add_sessions += 1
            cart_add_devices.add(ev.device_hash)
            if d_key in daily_map:
                daily_map[d_key]["cartAdds"] += 1
        elif ev.event_type == "category" and ev.label:
            category_views[ev.label] = category_views.get(ev.label, 0) + 1

    qr_orders_count = 0
    qr_revenue = Decimal(0)
    qr_visits = set()
    qr_order_devices = set()

    salon_orders_count = 0
    salon_revenue = Decimal(0)
    salon_visits = set()

    counter_orders_count = 0
    counter_revenue = Decimal(0)

    for oid, origin, visit_id, dev_hash, created_at, tnum, o_total in order_rows:
        amt = Decimal(str(o_total or 0))
        d_key = str(business_day(created_at))
        s_key = _shift_bucket(created_at)

        if tnum is None or origin == "counter":
            counter_orders_count += 1
            counter_revenue += amt
            continue

        t_meta = tables_map.get(tnum, {"sector": "salon"})
        sec_key = "afuera" if t_meta["sector"] == "afuera" else "salon"

        if origin == "qr":
            qr_orders_count += 1
            qr_revenue += amt
            qr_visits.add(visit_id)
            if dev_hash:
                qr_order_devices.add(dev_hash)
            if d_key in daily_map:
                daily_map[d_key]["qrOrders"] += 1
                daily_map[d_key]["qrRevenue"] += amt
            shifts_map[s_key]["qrOrders"] += 1
            sectors_map[sec_key]["qrOrders"] += 1
            get_tstat(tnum)["qrOrders"] += 1
        else:
            salon_orders_count += 1
            salon_revenue += amt
            salon_visits.add(visit_id)
            if d_key in daily_map:
                daily_map[d_key]["salonOrders"] += 1
                daily_map[d_key]["salonRevenue"] += amt
            shifts_map[s_key]["salonOrders"] += 1
            sectors_map[sec_key]["salonOrders"] += 1
            get_tstat(tnum)["salonOrders"] += 1

    calls_count = len(calls)
    for c in calls:
        d_key = str(business_day(c.created_at))
        s_key = _shift_bucket(c.created_at)
        t_meta = tables_map.get(c.table_number, {"sector": "salon"})
        sec_key = "afuera" if t_meta["sector"] == "afuera" else "salon"
        if d_key in daily_map:
            daily_map[d_key]["calls"] += 1
        shifts_map[s_key]["calls"] += 1
        sectors_map[sec_key]["calls"] += 1
        get_tstat(c.table_number)["calls"] += 1

    total_table_orders = qr_orders_count + salon_orders_count
    qr_adoption_pct = round((qr_orders_count / total_table_orders) * 100, 1) if total_table_orders > 0 else 0.0

    # Funnel consistency: if orders exist before tracking started, effective denominator uses max(scan_sessions, len(qr_visits))
    effective_scans = max(scan_sessions, len(qr_order_devices)) if scan_sessions > 0 else 0
    conversion_pct = round(min(100.0, (len(qr_order_devices or qr_visits) / effective_scans) * 100), 1) if effective_scans > 0 else 0.0
    cart_rate_pct = round(min(100.0, (max(cart_add_sessions, len(qr_order_devices)) / effective_scans) * 100), 1) if effective_scans > 0 else 0.0

    qr_avg_ticket = float((qr_revenue / qr_orders_count).quantize(Decimal("0.01"))) if qr_orders_count > 0 else 0.0
    salon_avg_ticket = float((salon_revenue / salon_orders_count).quantize(Decimal("0.01"))) if salon_orders_count > 0 else 0.0

    top_categories = [
        {"name": name, "views": cnt}
        for name, cnt in sorted(category_views.items(), key=lambda x: (-x[1], x[0]))
    ]

    top_tables = sorted(
        table_stats.values(),
        key=lambda x: (-(x["scans"] + x["qrOrders"] * 2), -x["salonOrders"], x["table"]),
    )[:15]

    return {
        "periodTitle": title,
        "periodNote": note,
        "start": str(start),
        "end": str(end),
        "funnel": {
            "scanSessions": scan_sessions,
            "uniqueDevices": len(scan_devices),
            "cartAddSessions": cart_add_sessions,
            "cartAddDevices": len(cart_add_devices),
            "qrOrdersCount": qr_orders_count,
            "qrOrderDevices": len(qr_order_devices),
            "qrUniqueVisits": len(qr_visits),
            "callsCount": calls_count,
            "cartRatePct": cart_rate_pct,
            "conversionPct": conversion_pct,
        },
        "comparison": {
            "totalTableOrders": total_table_orders,
            "qrOrdersCount": qr_orders_count,
            "salonOrdersCount": salon_orders_count,
            "counterOrdersCount": counter_orders_count,
            "qrAdoptionPct": qr_adoption_pct,
            "qrRevenue": float(qr_revenue),
            "salonRevenue": float(salon_revenue),
            "counterRevenue": float(counter_revenue),
            "qrAvgTicket": qr_avg_ticket,
            "salonAvgTicket": salon_avg_ticket,
        },
        "sectors": [sectors_map["salon"], sectors_map["afuera"]],
        "shifts": [shifts_map[sn] for sn in shift_names],
        "topCategories": top_categories,
        "topTables": top_tables,
        "daily": [
            {
                **d,
                "qrRevenue": float(d["qrRevenue"]),
                "salonRevenue": float(d["salonRevenue"]),
            }
            for d in daily_map.values()
        ],
    }


@router.get('/{id}')
def detail(id: str,auth=Depends(current_session),db=Depends(get_db)):
    admin(auth)
    return report(db,auth[0],sale_id=id)


def correction_preview(db,sale,data,stock_plan=False):
    if sale.version != data.expectedVersion:
        fail('La venta cambió. Volvé a abrir el detalle y revisá la corrección.')
    previous={i['id']:i for i in sale.current_items}
    if len(data.items)!=len(previous) or set(i.id for i in data.items)!=set(previous):
        fail('La corrección debe conservar los renglones originales.',422)
    lines=[]
    for i in data.items:
        old=previous[i.id]
        product=db.get(Product,i.productId)
        if not product: fail('Producto inexistente.',422)
        changed=i.productId != old['productId']
        lines.append({**old,'productId':i.productId,'name':product.name if changed else old['name'],
                      'options':'' if changed else old.get('options',''),
                      'quantity':i.quantity,'unitPrice':str(i.unitPrice.quantize(Decimal('0.01'))),'subtotal':str((i.quantity*i.unitPrice).quantize(Decimal('0.01')))})
    total=sum((Decimal(i['subtotal']) for i in lines),Decimal(0))
    if total > Decimal('9999999999.99'): fail('Total fuera del límite admitido.',422)
    if lines == sale.current_items: fail('No hay cambios para guardar.',422)
    before=dict(items=sale.current_items,total=str(sale.current_total))
    from .stock_accounting import correction_plan
    deltas,rows,stock_changes=correction_plan(db,sale,data,lines)
    after=dict(items=lines,total=str(total))
    result=dict(before=before,after=after,reason=data.reason,version=sale.version,stockChanges=stock_changes)
    return (result,deltas,rows) if stock_plan else result


def locked_sale(db,id):
    sale=db.scalar(select(Sale).where(Sale.id==id).with_for_update().execution_options(populate_existing=True))
    if not sale:fail('Venta inexistente.',404)
    return sale


@router.post('/{id}/preview')
def preview(id: str,data: CorrectionIn,auth=Depends(current_session),db=Depends(get_db)):
    admin(auth)
    return correction_preview(db,locked_sale(db,id),data)


@router.post('/{id}/corrections')
def correct(id: str,data: CorrectionIn,key: str=Header(alias='Idempotency-Key'),auth=Depends(current_session),db=Depends(get_db)):
    admin(auth)
    sale=locked_sale(db,id)
    def apply():
        change,deltas,rows=correction_preview(db,sale,data,stock_plan=True)
        sale.version+=1
        correction=SaleCorrection(id=uid(),sale_id=id,version=sale.version,user_id=auth[0].id,
            administrator=auth[0].name,reason=data.reason,before=change['before'],after=change['after'])
        db.add(correction)
        db.flush()
        from .stock_accounting import apply_correction
        apply_correction(db,deltas,rows,correction,auth[0].id,data.reason)
        sale.current_items=change['after']['items']
        sale.current_total=Decimal(change['after']['total'])
        db.flush()
        return {'id':id,'version':sale.version}
    result=once(db,key,'correct:'+id,data.model_dump(mode='json'),apply)
    db.commit()
    return result
