"""Regenerate the candidate menu and the matching database rules from the original test shop."""
from pathlib import Path
import re, json
here=Path(__file__).parent
html=(here.parent/'index.html').read_text()
products=[]
for line in html.splitlines():
    m=re.search(r"\{id:'([^']+)',name:'([^']+)',category:'([^']+)',price:(\d+),description:'([^']+)',art:'[^']+'(?:,image:'([^']+)')?\}",line)
    if m:
        id,name,category,price,description,image=m.groups()
        products.append(dict(id=id,name=name,category=category,price=int(price),description=description,image=image))
assert len(products)>=40 and len(set(p['id'] for p in products))==len(products)
(here/'menu.mjs').write_text('export const menu = '+json.dumps(products,ensure_ascii=False,indent=2)+';\n')
ids='/^('+'|'.join(p['id'] for p in products)+')$/'
admin="auth != null && auth.token.firebase.sign_in_provider === 'google.com' && auth.token.email_verified === true && root.child('pickupV1/private/staffUid').val() === auth.uid"
owner="auth != null && data.child('owner').val() === auth.uid"
settings="root.child('pickupV1/settings/acceptUntil').val()"
status="(!data.exists() && newData.val() === 'new') || (data.val() === 'new' && (newData.val() === 'accepted' || newData.val() === 'rejected')) || (data.val() === 'accepted' && (newData.val() === 'ready' || newData.val() === 'rejected')) || (data.val() === 'ready' && newData.val() === 'collected')"
order={
  '.read': owner,
  '.write': "auth != null && auth.token.firebase.sign_in_provider === 'anonymous' && !data.exists() && newData.exists() && "+settings+" > now && $code.matches(/^[0-9]{6}$/) && newData.child('owner').val() === auth.uid && newData.child('status').val() === 'new'",
  '.validate': "newData.hasChildren(['owner','createdAt','pickupAt','items','status'])",
  'owner':{'.validate':'newData.isString() && newData.val() === auth.uid'},
  'createdAt':{'.validate':'newData.isNumber() && newData.val() >= now - 10000 && newData.val() <= now + 1000'},
  'pickupAt':{'.validate': 'newData.isNumber() && newData.val() >= now + 840000 && newData.val() <= now + 3600000 && newData.val() <= '+settings},
  'status':{'.write': '('+admin+') && data.exists() && newData.exists()', '.validate':status},
  'items':{'.validate':'newData.hasChildren()', '$id':{
    '.validate': """root.child('pickupV1/menu').child($id).exists() && newData.hasChildren(['quantity','name','price'])""",
    'quantity':{'.validate':'newData.isNumber() && newData.val() >= 1 && newData.val() <= 5 && newData.val() % 1 === 0'},
    'name':{'.validate':"""newData.isString() && newData.val() === root.child('pickupV1/menu').child($id).child('name').val()"""},
    'price':{'.validate':"""newData.isNumber() && ((root.child('pickupV1/menu').child($id).child('promoUntil').val() > now && newData.val() === root.child('pickupV1/menu').child($id).child('promoPrice').val()) || ((root.child('pickupV1/menu').child($id).child('promoUntil').val() === null || root.child('pickupV1/menu').child($id).child('promoUntil').val() <= now) && newData.val() === root.child('pickupV1/menu').child($id).child('price').val()))"""},
    '$other':{'.validate':False}
  }},
  '$other':{'.validate':False}
}
until="root.child('pickupV1/settings/acceptUntil').val()"
menu_rules={
   '.write':admin, 
   '.validate':"$id.matches(/^[a-z0-9-]{1,48}$/) && newData.hasChildren(['name','price','allergens','category','description']) && (newData.child('promoUntil').exists() === newData.child('promoPrice').exists()) && (!newData.child('promoPrice').exists() || newData.child('promoPrice').val() < newData.child('price').val())",
   'name':{'.validate':'newData.isString() && newData.val().length >= 2 && newData.val().length <= 72'},
   'price':{'.validate':'newData.isNumber() && newData.val() >= 1 && newData.val() <= 50000 && newData.val() % 1 === 0'},
   'allergens':{'.validate':'newData.isString() && newData.val().length >= 3 && newData.val().length <= 220'},
   'category':{'.validate':"newData.isString() && newData.val().matches(/^(burger|pommes|broetchen|crepes|heiss|kalt|menues)$/)"},
   'description':{'.validate':'newData.isString() && newData.val().length <= 220'},
   'promoPrice':{'.validate':'newData.isNumber() && newData.val() >= 1 && newData.val() % 1 === 0'},
   'promoUntil':{'.validate':'newData.isNumber() && newData.val() <= now + 2678400000'},
   '$other':{'.validate':False}
}
rules={'rules':{'.read':False,'.write':False,'pickupV1':{
  'settings':{'.read':True,
    'acceptUntil':{'.write':admin,'.validate':'newData.isNumber() && (newData.val() === 0 || (newData.val() > now && newData.val() <= now + 28800000))'},
    'nextOpenAt':{'.write':'('+admin+') && newData.exists()', '.validate':'newData.isNumber() && (newData.val() === 0 || (newData.val() > now && newData.val() <= now + 2678400000))'}
  },
  'menu':{'.read':True,'$id':menu_rules},
  'orders':{'.read':admin,'.indexOn':['createdAt'],'$code':order}
}}}
(here/'database.rules.json').write_text(json.dumps(rules,ensure_ascii=False,indent=2)+'\n')
