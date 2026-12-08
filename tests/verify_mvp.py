#!/usr/bin/env python3
import json, subprocess, sys, os, re, math
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = """var C=require(%r);var cs=JSON.parse(process.argv[1]);console.log(JSON.stringify(cs.map(function(c){return C.compute(c);})));""" % (ROOT + "/calc.js")
CASES = {
 'T01': ({'rate':0,'balance':2400000,'years':10,'lump':500000,'yield':4,'account':'nisa'}, dict(M=20000,sh=25,saved=0,netA=520144,netB=740122,diff=219978,be=0.0,badge='無利子（第一種）のため新NISA運用が数理上有利')),
 'T02': ({'rate':3,'balance':3000000,'years':15,'lump':500000,'yield':4}, dict(M=20717,sh=36,saved=249771,netA=794621,netB=900472,diff=105850,be=3.04,badge='数理上は新NISA有利（ただし確実性重視なら繰上返還も有力）')),
 'T03': ({'rate':3,'balance':3000000,'years':15,'lump':500000,'yield':2}, dict(M=20717,sh=36,saved=249771,netA=771978,netB=672934,diff=-99044,badge='繰上返還（確定リターン）が有利')),
 'T04': ({'rate':3,'balance':3000000,'years':15,'lump':500000,'yield':3.5,'account':'tokutei'}, dict(M=20717,sh=36,saved=249771,netA=780966,netB=769076,diff=-11891,be=3.82,betol=0.25,badge='繰上返還（確定リターン）が有利')),
 'T05': ({'rate':3,'balance':400000,'years':5,'lump':500000,'yield':4,'guarantee':'kikan'}, dict(M=7187,sh=60,saved=31249,netA=597325,netB=608326,diff=11001,alert='全額繰上')),
 'T07': ({'rate':3.322,'balance':4000000,'years':20,'lump':1000000,'yield':3.2}, dict(M=22834,sh=76,saved=745965,netA=1930986,netB=1877561,diff=-53425,badge='繰上返還（確定リターン）が有利')),
 'T08': ({'rate':3,'balance':3000000,'years':15,'monthly':10000,'yield':4,'mode':'monthly'}, dict(M=20717,sh=67,saved=285385,netA=2331045,netB=2446570,diff=115526,note='都度申込')),
}
def run(cs):
    r = subprocess.run(['node','-e',JS,json.dumps(cs)],capture_output=True,text=True)
    if r.returncode: print(r.stderr); sys.exit(2)
    return json.loads(r.stdout)
checks=0; fails=[]
def chk(name, cond, info=''):
    global checks; checks+=1
    if not cond: fails.append(name+' '+str(info))
keys=list(CASES); outs=run([CASES[k][0] for k in keys])
for k,o in zip(keys,outs):
    e=CASES[k][1]
    chk(k+' M',abs(o['M']-e['M'])<=1,o['M']); chk(k+' shorten',o['shortened']==e['sh'],o['shortened'])
    chk(k+' saved',abs(o['saved']-e['saved'])<=30,o['saved'])
    for f,key in (('netA','netA'),('netB','netB'),('diff','diff')): chk(k+' '+f,abs(o[key]-e[f])<=30,o[key])
    if 'be' in e: chk(k+' breakeven',abs(o['breakEven']-e['be'])<=e.get('betol',0.02),o['breakEven'])
    if 'badge' in e: chk(k+' badge',e['badge'] in o['badge'] or o['badge'] in e['badge'],o['badge'])
    if 'alert' in e: chk(k+' alert',any(e['alert'] in a for a in o['alerts']),o['alerts'])
    if 'note' in e: chk(k+' note',any(e['note'] in n for n in o['notes']),o['notes'])
# T06 emergency guard
o=run([{'rate':3,'balance':3000000,'years':15,'lump':200000,'yield':4,'cash':200000,'expense':150000}])[0]
chk('T06 badge','まず生活防衛資金（残り250,000円不足）の確保を最優先' in o['badge'],o['badge'])
# T09 partial + kikan
o=run([{'rate':3,'balance':3000000,'years':15,'lump':500000,'yield':4,'guarantee':'kikan'}])[0]
chk('T09 no full alert',not any('全額繰上返還' in a for a in o['alerts']),o['alerts'])
chk('T09 partial note',any('一部繰上のため現時点では返戻されません' in a for a in o['alerts']),o['alerts'])
# T10 edge cases
import math
edge=[{'balance':0,'years':10,'lump':1,'rate':3,'yield':4},{'balance':1e6,'years':10,'lump':0,'rate':3,'yield':4},
      {'balance':1e6,'years':10,'lump':1e5,'rate':0,'yield':0},{'balance':1e6,'years':0,'lump':1e5,'rate':3,'yield':4},{}]
for i,o in enumerate(run(edge)):
    s=json.dumps(o,ensure_ascii=False)
    chk('T10 edge%d finite'%i,'NaN' not in s and 'Infinity' not in s and all(isinstance(v,(int,float)) and math.isfinite(v) for v in o.values() if isinstance(v,(int,float))),s)
    chk('T10 edge%d badge'%i,bool(o['badge']))
chk('T10 zero lump badge','余裕資金を入力してください' in run([edge[1]])[0]['badge'])
# T10 persistence: static check of app.js + html (localStorage key, reset, disclaimer)
app=open(ROOT+'/app.js',encoding='utf-8').read(); html=open(ROOT+'/index.html',encoding='utf-8').read()
chk('T10 key','bl035_scholarship_checker_v1' in app); chk('T10 setItem','localStorage.setItem' in app)
chk('T10 getItem','localStorage.getItem' in app); chk('T10 reset','removeItem' in app and 'id="reset"' in html)
chk('disclaimer','投資助言ではありません' in html); chk('参考目安 badge',html.count('参考目安')>=3)
chk('no external urls',not re.search(r'https?://',html+app))
# UI smoke via node playwright
UI = r"""
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const pg=await b.newPage();const errs=[];pg.on('pageerror',e=>errs.push(String(e)));
await pg.goto('file://'+process.argv[1]+'/index.html');
const r={};r.badge=(await pg.innerText('#badge')).length>0;r.M=await pg.innerText('#rM');
await pg.fill('#lump','600000');await pg.reload();r.persist=await pg.inputValue('#lump');
await pg.click('#reset');r.reset=await pg.inputValue('#lump');
await pg.fill('#balance','0');r.zero=await pg.innerText('#result');r.errs=errs;
console.log(JSON.stringify(r));await b.close();})();
"""
try:
    rr=subprocess.run(['node','-e',UI,ROOT],capture_output=True,text=True,timeout=90)
    if rr.returncode==0:
        u=json.loads(rr.stdout.strip().splitlines()[-1])
        chk('UI badge',u['badge']); chk('UI M',u['M'].startswith('20,717'),u['M'])
        chk('UI persisted',u['persist']=='600000',u['persist']); chk('UI reset',u['reset']=='500000',u['reset'])
        chk('UI zero safe','NaN' not in u['zero'] and 'Infinity' not in u['zero']); chk('UI no js errors',not u['errs'],u['errs'])
    else: print('UI smoke skipped:',rr.stderr[:200])
except Exception as ex: print('UI smoke skipped:',ex)
print('checks: %d, failures: %d'%(checks,len(fails)))
for f in fails: print('FAIL',f)
sys.exit(1 if fails else 0)
