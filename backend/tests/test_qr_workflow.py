from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from fastapi.testclient import TestClient
from sqlalchemy import select,delete,func
from app.main import app
from app.db import SessionLocal
from app.models import Order,OrderItem,Visit,AttentionCall,Operation,Product,StockMovement,StockItem,User
from test_mysql import fixture,key,HEADERS,account,pay
from test_stock import configured,qty,supplier
import pytest

@pytest.fixture
def qr(fixture,monkeypatch):
 f=fixture
 # Only the fixture table (outside the 15 real tables) is admitted for these tests.
 import app.menu_catalog as menus
 original=menus.menu
 def menu(n,db):
  if n==f['table']:
   from app.main import catalog
   return catalog(db,None)
  return original(n,db)
 monkeypatch.setattr(menus,'menu',menu)
 yield f
 with SessionLocal() as db:
  db.execute(delete(AttentionCall).where(AttentionCall.table_number==f['table']))
  db.execute(delete(Operation).where((Operation.scope.like('qr:%:'+str(f['table'])))|(Operation.scope.like('call:%:'+str(f['table'])))))
  db.commit()

def client():return TestClient(app,headers={**HEADERS,'X-Public-Device':key()+key()})
def send(c,f,token=None,items=None):return c.post(f"/api/public/qr/{f['table']}/orders",json={'items':items or [{'productId':f['product'],'quantity':1}]},headers={'Idempotency-Key':token or key()})

def test_two_devices_one_visit_private_orders_and_retries(qr):
 f=qr;sid=configured(f,initial=3);a=client();b=client();token=key()
 with ThreadPoolExecutor(2) as pool:results=list(pool.map(lambda pair:send(pair[0],f,pair[1]),[(a,token),(b,key())]))
 assert all(r.status_code==200 for r in results),[r.text for r in results]
 assert qty(sid)==1
 assert send(a,f,token).json()==results[0].json();assert qty(sid)==1
 for c in (a,b):assert len(c.get(f"/api/public/qr/{f['table']}/orders").json())==1
 assert a.get(f"/api/public/qr/{f['table']}/operations/{token}").json()['confirmed']
 assert not b.get(f"/api/public/qr/{f['table']}/operations/{token}").json()['confirmed']
 with SessionLocal() as db:
  visits=list(db.scalars(select(Visit).where(Visit.active_table==f['table'])));assert len(visits)==1;v=visits[0].id
 assert account(f,v)['balance']==2000
 assert pay(f,v,2000).status_code==200
 assert f['client'].post('/api/visits/'+v+'/close').status_code==409
 for r in results:
  oid=r.json()['id']
  for state in ['pendiente','en preparación']:
   assert f['client'].post('/api/orders/'+oid+'/advance',json={'expectedStatus':state}).status_code==200
 assert f['client'].post('/api/visits/'+v+'/close').status_code==200
 assert qty(sid)==1

def test_call_has_no_cart_no_visit_and_persists_until_attended(qr):
 f=qr;a=client();b=client();url=f"/api/public/qr/{f['table']}/call"
 assert a.post(url,json={'items':[{'productId':f['product'],'quantity':1}]},headers={'Idempotency-Key':key()}).status_code==422
 token_a=key();token_b=key()
 with ThreadPoolExecutor(2) as pool:rs=list(pool.map(lambda pair:pair[0].post(url,json={},headers={'Idempotency-Key':pair[1]}),[(a,token_a),(b,token_b)]))
 assert all(r.status_code==200 for r in rs)
 assert rs[0].json()['id']==rs[1].json()['id'];assert set(rs[0].json())=={'id','table','createdAt','status'}
 assert a.get(f"/api/public/qr/{f['table']}/operations/{token_a}").json()['confirmed']
 assert b.get(f"/api/public/qr/{f['table']}/operations/{token_b}").json()['confirmed']
 assert not a.get(f"/api/public/qr/{f['table']}/operations/{key()}").json()['confirmed']
 with SessionLocal() as db:assert db.scalar(select(Visit).where(Visit.active_table==f['table'])) is None
 assert any(c['table']==f['table'] for c in f['client'].get('/api/state').json()['calls'])
 cid=rs[0].json()['id'];assert f['client'].post('/api/calls/'+cid+'/attend',json={}).status_code==200
 with SessionLocal() as db:
  c=db.get(AttentionCall,cid);assert c.attended_by==f['user_id'] and c.attended_at and c.pending_table is None

def test_pack_receipt_presentations_and_stock_disabled(qr):
 f=qr;sid=configured(f,initial=0);sp=supplier(f)
 body={'action':'receive','expectedVersion':1,'packageType':'pack','packages':3,'unitsPerPackage':6,'totalCost':'18000','supplierId':sp}
 with SessionLocal() as db:body['expectedVersion']=db.get(StockItem,sid).version
 r=f['client'].post('/api/stock/items/'+sid+'/movements',json=body,headers={'Idempotency-Key':key()});assert r.status_code==200,r.text
 assert qty(sid)==18
 with SessionLocal() as db:
  p=db.get(Product,f['product']);p.sizes=[{'name':'Docena','salePrice':9000,'stockUnits':12,'enabled':True}];db.commit()
 a=client();items=[{'productId':f['product'],'size':'Docena','quantity':1}]
 r=send(a,f,items=items);assert r.status_code==200,r.text
 assert r.json()['total']==9000 and qty(sid)==6
 assert send(a,f,items=items).status_code==409;assert qty(sid)==6
 with SessionLocal() as db:
  p=db.get(Product,f['product']);p.stock_mode='manual';p.sizes=[{'name':'Docena','salePrice':9500,'stockUnits':12,'enabled':True}];db.commit()
 assert send(a,f,items=items).json()['total']==9500;assert qty(sid)==6
 own=a.get(f"/api/public/qr/{f['table']}/orders").json();assert sorted(o['total'] for o in own)==[9000,9500]

def test_product_flavor_options_validation(qr):
 f=qr;a=client()
 with SessionLocal() as db:
  p=db.get(Product,f['product'])
  p.flavor_options=['Naranja','Durazno','Multifruta']
  db.commit()
 try:
  # Missing flavor -> 422
  r=send(a,f,items=[{'productId':f['product'],'quantity':1}])
  assert r.status_code==422, r.text
  # Invalid flavor -> 422
  r=send(a,f,items=[{'productId':f['product'],'quantity':1,'flavors':['Frutilla']}])
  assert r.status_code==422, r.text
  # Multiple flavors -> 422
  r=send(a,f,items=[{'productId':f['product'],'quantity':1,'flavors':['Naranja','Durazno']}])
  assert r.status_code==422, r.text
  # Valid flavor -> 200
  r=send(a,f,items=[{'productId':f['product'],'quantity':1,'flavors':['Naranja']}])
  assert r.status_code==200, r.text
  data=r.json()
  assert data['items'][0]['flavors']==['Naranja']
 finally:
  with SessionLocal() as db:
   p=db.get(Product,f['product'])
   p.flavor_options=[]
   db.commit()


def test_qr_order_seen_at_lifecycle_when_opening_table(qr):
 f=qr;a=client();staff=f['client']
 # 1. First QR order arrives -> seenAt is None (table shows purple alert)
 r1=send(a,f);assert r1.status_code==200
 o1_id=r1.json()['id']
 st1=staff.get('/api/state').json()
 o1_state=next(o for o in st1['orders'] if o['id']==o1_id)
 assert o1_state['origin']=='qr' and o1_state['seenAt'] is None
 visit_id=o1_state['accountId']

 # 2. Waitress opens table -> ack-orders marks order #1 as seen automatically (without marking delivered)
 ack1=staff.post(f'/api/visits/{visit_id}/ack-orders')
 assert ack1.status_code==200 and ack1.json()['acknowledged']==1
 st2=staff.get('/api/state').json()
 o1_after=next(o for o in st2['orders'] if o['id']==o1_id)
 assert o1_after['seenAt'] is not None and o1_after['status']=='pendiente'

 # 3. Customer orders another item by QR later -> new order #2 has seenAt=None (table turns purple again!)
 r2=send(a,f);assert r2.status_code==200
 o2_id=r2.json()['id']
 st3=staff.get('/api/state').json()
 o2_state=next(o for o in st3['orders'] if o['id']==o2_id)
 assert o2_state['seenAt'] is None

 # 4. Waitress opens table again -> order #2 is marked seen
 ack2=staff.post(f'/api/visits/{visit_id}/ack-orders')
 assert ack2.status_code==200 and ack2.json()['acknowledged']==1
 st4=staff.get('/api/state').json()
 assert all(o['seenAt'] is not None for o in st4['orders'] if o['accountId']==visit_id)


def test_qr_tracking_anti_staff_dedup_and_strategic_analytics(qr):
 from app.models import QrEvent
 f=qr;a=client();staff=f['client']
 try:
  # 1. Staff cannot access /api/sales/strategic
  assert staff.get('/api/sales/strategic').status_code==403

  # 2. Events sent from a staff-authenticated device must be ignored (anti-staff filter)
  r_staff=staff.post(f"/api/public/qr/{f['table']}/track",json={'eventType':'scan'},headers={'X-Public-Device':key()+key()})
  assert r_staff.status_code==200 and r_staff.json()['recorded'] is False and r_staff.json()['reason']=='staff'

  # 3. Customer scans QR -> recorded=True; duplicate scan within 30 min -> recorded=False (dedup)
  r_scan1=a.post(f"/api/public/qr/{f['table']}/track",json={'eventType':'scan'})
  assert r_scan1.status_code==200 and r_scan1.json()['recorded'] is True
  r_scan2=a.post(f"/api/public/qr/{f['table']}/track",json={'eventType':'scan'})
  assert r_scan2.status_code==200 and r_scan2.json()['recorded'] is False and r_scan2.json()['dedup'] is True

  # 4. Customer opens category and adds to cart, then sends a QR order
  assert a.post(f"/api/public/qr/{f['table']}/track",json={'eventType':'category','label':'Helados'}).json()['recorded'] is True
  assert a.post(f"/api/public/qr/{f['table']}/track",json={'eventType':'cart_add'}).json()['recorded'] is True
  assert send(a,f).status_code==200

  # 5. Promote to admin and query /api/sales/strategic
  with SessionLocal() as db:
   db.get(User,f['user_id']).role='admin';db.commit()
  st=staff.get('/api/sales/strategic')
  assert st.status_code==200, st.text
  data=st.json()
  assert data['funnel']['scanSessions']>=1
  assert data['funnel']['cartAddSessions']>=1
  assert data['funnel']['qrOrdersCount']>=1
  assert data['comparison']['qrOrdersCount']>=1
  assert any(c['name']=='Helados' and c['views']>=1 for c in data['topCategories'])
  assert any(t['table']==f['table'] and t['scans']>=1 and t['qrOrders']>=1 for t in data['topTables'])
 finally:
  with SessionLocal() as db:
   db.execute(delete(QrEvent).where(QrEvent.table_number==f['table']))
   db.commit()
