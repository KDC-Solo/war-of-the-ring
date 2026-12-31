"""Trace the 105 region outlines from docs/board-flat.jpg (board photos, not in this repo) and write
src/data/shapes.json: shared border lines + one closed outline per region, in board units.
Then check the neighbours found in the picture against data/regions.json (the list checked by hand).

Run:  python3 tools/trace_regions.py      (needs numpy + OpenCV)
Only the outline geometry goes into the app; none of the printed artwork does."""
import cv2,numpy as np,json,collections
import os
P=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'; d=json.load(open(P+'data/regions.json')); R=d['regions']; Z=2
im=cv2.imread(P+'docs/board-flat.jpg'); mn=im.min(2); mx=im.max(2)
k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(17,17)); th=cv2.subtract(mn,cv2.morphologyEx(mn,cv2.MORPH_OPEN,k)).astype(np.float32)
white=(th>48).astype(np.uint8)
mb=cv2.GaussianBlur(mx,(5,5),0); bh=cv2.subtract(cv2.morphologyEx(mb,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(27,27))),mb)
blk=((mb<88)&(bh>42)).astype(np.uint8)
for x in (325,649,975): blk[:,x*5-20:x*5+20]=cv2.morphologyEx(blk[:,x*5-20:x*5+20],cv2.MORPH_OPEN,np.ones((1,9),np.uint8))
blk[449*5-20:449*5+20]=cv2.morphologyEx(blk[449*5-20:449*5+20],cv2.MORPH_OPEN,np.ones((9,1),np.uint8))
blk=cv2.morphologyEx(blk,cv2.MORPH_OPEN,np.ones((5,5),np.uint8))
def keep(m,mind):
    n,l,st,_=cv2.connectedComponentsWithStats(m,connectivity=8); ok=np.maximum(st[:,2],st[:,3])>=mind; ok[0]=False; return ok[l].astype(np.uint8)
for r in R:
    if r['settlement']:
        x,y=(r['x']-260)*5,(r['y']-267)*5; q=(70,70) if r['settlement']!='town' else (45,45)
        white[max(0,y-q[1]-20):y+q[1],x-q[0]-15:x+q[0]]=0
        blk[max(0,y-q[1]-20):y+q[1],x-q[0]-15:x+q[0]]=0
n_,l_,st_,_c=cv2.connectedComponentsWithStats(white,connectivity=8)
txt=(st_[:,3]<70)&(st_[:,2]<330)&~((st_[:,2]>100)&(st_[:,4]<st_[:,2]*4)); txt|=st_[:,4]<60; txt[0]=True; white=(~txt)[l_].astype(np.uint8); blk[:,321*5:329*5]=0; blk[:,645*5:653*5]=0; blk[:490*5,971*5:979*5]=0; blk=keep(blk,85)
for x,y in ((598,535),(878,695)): white[(y-14)*5:(y+14)*5,(x-19)*5:(x+19)*5]=0; blk[(y-14)*5:(y+14)*5,(x-19)*5:(x+19)*5]=0
for x,y1 in ((325,901),(975,490)):
    a_=slice(0,y1*5),slice((x-5)*5,(x+5)*5); v_=white[a_]; v_[cv2.dilate(cv2.morphologyEx(v_.copy(),cv2.MORPH_OPEN,np.ones((45,1),np.uint8)),np.ones((3,9),np.uint8))>0]=0
for q_ in (white,blk): q_[590*5:662*5,1040*5:1142*5]=0
c=np.maximum(white,blk).astype(np.float32)*255
U=lambda *v:[int(q*5) for q in v]
for x0,y0,x1,y1 in [(210,14,373,65),(656,13,1100,65),(1108,16,1168,190),(1177,16,1283,190),(1221,305,1284,597),(927,838,1090,888),(1098,730,1187,888),(1195,730,1285,888)]:
    a,b,e,f=U(x0,y0,x1,y1); c[b:f,a:e]=0
H=[[(314,63),(330,40),(358,14)],[(353,63),(346,45),(339,31)],[(362,10),(367,15),(372,28)],[(782,61),(850,38),(919,14)],[(792,63),(800,54)],[(869,63),(872,31)],[(922,63),(922,14)],[(998,65),(1004,30),(1008,3)],
[(1107,166),(1169,162)],[(1176,164),(1230,150),(1299,125)],[(1220,324),(1299,316)],[(1220,514),(1299,506)],[(1097,792),(1188,787)],[(1194,786),(1299,782)],[(987,838),(975,862),(969,884),(964,897)],[(1096,735),(1124,728)],[(1150,583),(1158,572)]]
H+=[[(283,300),(300,308),(318,305),(330,300)],[(1068,319),(1078,322)]]
H+=[[(623,596),(616,609),(607,617),(598,617),(592,626),(593,635)],[(593,577),(599,571),(623,595),(644,608)],
[(417,596),(412,622),(415,651),(408,674),(391,695),(367,716),(343,735),(318,747),(311,758),(318,768),(337,767),(370,747),(396,733),(419,723),(440,729),(471,735),(477,740),(484,718),(488,692),(495,683)]]
H+=[[(770,858),(732,865),(715,882),(699,904)],[(311,758),(318,768)],
[(967,526),(992,505),(1005,523)],[(1032,529),(1039,518),(1070,519),(1088,523),(1122,514),(1152,518),(1193,513),(1223,516)],[(1088,523),(1065,544),(1061,558),(1057,564)],[(1152,518),(1148,553),(1161,559),(1152,584)],
[(979,659),(988,662),(992,669),(1004,675),(1016,663),(1029,654),(1034,643)],[(978,659),(984,690),(981,694),(970,729),(984,725),(994,740),(983,752)],
[(994,740),(1000,738),(1040,747),(1060,737),(1100,733),(1125,728),(1150,722),(1180,715),(1200,709),(1240,714),(1299,717)],
[(299,84),(303,100),(302,116),(288,123),(277,148),(262,174)],[(919,14),(960,16),(975,12),(990,9),(1008,5),(1024,3)]]
cv2.polylines(c,[np.int32([[450*5,400*5],[433*5,427*5],[421*5,452*5]])],False,255,40)
for l in H: cv2.polylines(c,[np.int32([[x*5,y*5] for x,y in l])],False,255,9)
h,w=901*Z,1300*Z; m=(cv2.resize(c,(w,h),interpolation=cv2.INTER_AREA)>70).astype(np.uint8); 
D=cv2.distanceTransform(1-m,cv2.DIST_L2,5); cs=np.clip(255-D*8,0,255).astype(np.uint8)
M=np.zeros((h,w),np.int32); names=[r['id'] for r in R]+['sea','frame','rhun','nurnen','island']
def mk(n,x,y,r=5): cv2.circle(M,(int(x*Z),int(y*Z)),int(r*Z),names.index(n)+1,-1)
for r in R: mk(r['id'],r['x']-260,r['y']-267)
for x,y in [(200,330),(267,235),(180,500),(320,560),(330,690),(620,760),(230,90),(300,8),(340,5),(690,820),(560,730),(200,800),(757,775),(700,800)]: mk('sea',x,y)
mk('andrast',431,705); mk('gorgoroth',1200,620)
cv2.polylines(M,[np.int32([[x*Z,y*Z] for x,y in ((331,188.5),(337,180),(343,170),(346,161),(348,152))])],False,names.index('ered_luin')+1,3); mk('fords_of_isen',572,535)
mk('rhun',1110,360,14); mk('nurnen',1139,677,8); mk('island',733,782,5)
# true priority flood by cost, so a region can only cross a border at its weakest point last
import heapq
fr=names.index('frame')+1; M[0]=M[-1]=fr; M[:,0]=M[:,-1]=fr
lab=M.copy(); q=[]; n=0
b=(M>0)&(cv2.erode((M>0).astype(np.uint8),np.ones((3,3)))==0)
ys,xs=np.nonzero(b); L=lab.ravel().tolist(); C=cs.ravel().tolist()
q=[(0,i,int(y)*w+int(x)) for i,(y,x) in enumerate(zip(ys,xs)) if M[y,x]!=fr]; heapq.heapify(q); n=len(q); N=w*h
push,pop=heapq.heappush,heapq.heappop
while q:
    v,_,p=pop(q); l=L[p]
    for t in (p-1,p+1,p-w,p+w):
        if 0<=t<N and not L[t]: L[t]=l; n+=1; cc=C[t]; push(q,(cc if cc>v else v,n,t))
lab=np.array(L,np.int32).reshape(h,w);
np.save('/tmp/lab.npy',lab) if os.environ.get('KEEP') else None
# ---- crop to the playable part of the board -------------------------------------------------
X0,Y0,X1,Y1=176,5,1292,895
lab=lab[Y0*Z:Y1*Z,X0*Z:X1*Z]; wm=cv2.resize(white,(w,h),interpolation=cv2.INTER_AREA)[Y0*Z:Y1*Z,X0*Z:X1*Z]>0
lab=np.where(lab==names.index('frame')+1,names.index('sea')+1,lab)
for i in range(1,len(names)+1):   # drop crumbs: every region is one piece (the island aside)
    n,l,st,_=cv2.connectedComponentsWithStats((lab==i).astype(np.uint8),connectivity=4)
    if n>2:
        big=1+int(np.argmax(st[1:,4]))
        for j in range(1,n):
            if j!=big and st[j,4]<400:
                m_=l==j; ring=cv2.dilate(m_.astype(np.uint8),np.ones((3,3)))>0; v=lab[ring&~m_]; lab[m_]=np.bincount(v[v!=i]).argmax()
H_,W_=lab.shape; L=np.zeros((H_+2,W_+2),int); L[1:-1,1:-1]=lab
# ---- neighbours in the picture versus the checked list --------------------------------------
cnt=collections.Counter()
for a,b in ((lab[:,:-1],lab[:,1:]),(lab[:-1],lab[1:])):
    q_=a!=b
    for x,y in zip(np.minimum(a[q_],b[q_]).tolist(),np.maximum(a[q_],b[q_]).tolist()): cnt[(x,y)]+=1
key=lambda a,b: tuple(sorted((a,b)))
seen={key(names[a-1],names[b-1]) for a,b in cnt}
opn={key(r['id'],n) for r in R for n in r['adjacent']}; blk_={key(b['a'],b['b']) for b in d['blocked']}
sp={'sea','rhun','nurnen','island'}
bad=[('missing',p) for p in (opn|blk_) if p not in seen]+[('extra',p) for p in seen if not set(p)&sp and p not in opn|blk_]
print(f'open {len(opn&seen)}/{len(opn)}  blocked {len(blk_&seen)}/{len(blk_)}  problems {bad}')
assert not bad
# ---- cracks between pixels -> border lines between junctions --------------------------------
G=collections.defaultdict(list)
for y in range(H_+2):
    for x in range(1,W_+2):
        if L[y,x]!=L[y,x-1]: G[(x,y)].append((x,y+1)); G[(x,y+1)].append((x,y))
for y in range(1,H_+2):
    for x in range(W_+2):
        if L[y,x]!=L[y-1,x]: G[(x,y)].append((x+1,y)); G[(x+1,y)].append((x,y))
def sides(p,q):
    (x,y),(u,v)=p,q
    if x==u: t=min(y,v); return frozenset((int(L[t,x-1]),int(L[t,x])))
    t=min(x,u); return frozenset((int(L[y-1,t]),int(L[y,t])))
corner={(1,1),(W_+1,1),(1,H_+1),(W_+1,H_+1)}
J={p for p,n in G.items() if len(n)!=2}|corner
used=set(); arcs=[]
def walk(p,q):
    line=[p,q]; used.add((p,q)); used.add((q,p))
    while line[-1] not in J and line[-1]!=line[0]:
        n=[t for t in G[line[-1]] if t!=line[-2]][0]; used.add((line[-1],n)); used.add((n,line[-1])); line.append(n)
    return line
for p in sorted(J):
    for q in G[p]:
        if (p,q) not in used: arcs.append((sides(p,q),walk(p,q)))
for p in sorted(G):
    for q in G[p]:
        if (p,q) not in used: arcs.append((sides(p,q),walk(p,q)))
def smooth(l):
    a=np.array(l,float); 
    edge=lambda t: t[:,0].min()==t[:,0].max() or t[:,1].min()==t[:,1].max()
    if len(a)<5 or edge(a): return a[[0,-1]] if not (a[0]==a[-1]).all() else a
    loop=(a[0]==a[-1]).all(); k=min(4,(len(a)-1)//2)
    if loop: b=a[:-1]; b=sum(np.roll(b,s,0) for s in range(-k,k+1))/(2*k+1); b=np.vstack([b,b[:1]])
    else:
        b=a.copy()
        for i in range(1,len(a)-1): r=min(k,i,len(a)-1-i); b[i]=a[i-r:i+r+1].mean(0)
    c_=cv2.approxPolyDP(b.astype(np.float32).reshape(-1,1,2),0.55,False).reshape(-1,2)
    if (c_[0]!=b[0]).any(): c_=np.vstack([b[:1],c_])
    if (c_[-1]!=b[-1]).any(): c_=np.vstack([c_,b[-1:]])
    return c_
def river(l):
    """A river is printed as two white lines side by side: count white runs across the border."""
    a=np.array(l,float); hit=tot=0
    for i in range(6,len(a)-6,5):
        t=a[i+6]-a[i-6]; n=np.hypot(*t)
        if not n: continue
        nx,ny=-t[1]/n,t[0]/n; pr=[]
        for s in np.arange(-9,9.5,.5):
            x,y=int(a[i,0]-1+nx*s),int(a[i,1]-1+ny*s); pr.append(bool(wm[y,x]) if 0<=x<W_ and 0<=y<H_ else False)
        runs=sum(1 for u,v in zip([False]+pr,pr) if v and not u); hit+=runs>=2; tot+=1
    return hit/tot if tot else 0
nm=lambda i:'' if i==0 else names[i-1]
out=[]
for sd,l in arcs:
    a,b=sorted(nm(i) for i in sd); pts=[[round(float(x-1)/Z,1),round(float(y-1)/Z,1)] for x,y in smooth(l)]
    kind='edge' if a=='' else 'coast' if {a,b}&sp else 'open' if key(a,b) in opn else 'blocked'
    out.append({'a':a,'b':b,'kind':kind,'river':round(river(l),2) if kind=='open' else 0,'pts':pts,'n':len(l)})
# ---- chain each region's border lines into closed rings ---------------------------------------
def rings(name):
    es=[i for i,o in enumerate(out) if name in (o['a'],o['b'])]; res=[]; todo=set(es); k_=tuple
    ends=collections.defaultdict(list)
    for i in es: p=out[i]['pts']; ends[k_(p[0])].append(i); ends[k_(p[-1])].append(i)
    while todo:
        i=min(todo); todo.discard(i); ring=[i+1]; s0,e=k_(out[i]['pts'][0]),k_(out[i]['pts'][-1])
        while e!=s0:
            j=[t for t in ends[e] if t in todo][0]; todo.discard(j); q=out[j]['pts']
            f=k_(q[0])==e; ring.append(j+1 if f else -(j+1)); e=k_(q[-1] if f else q[0])
        res.append(ring)
    return res
sh={n:rings(n) for n in names if n!='frame'}
for n,r in sh.items():
    if n!='sea' and len(r)!=1: print('rings',n,len(r))
size=[X1-X0,Y1-Y0]
at={r['id']:[round(r['x']-260-X0,1),round(r['y']-267-Y0,1)] for r in R}
os.makedirs(P+'src/data',exist_ok=True)
# single lines on the board that only look double (checked by eye against the photos)
not_river={key(*p) for p in (('carrock','old_forest_road'),('old_forest_road','rhosgobel'),('moria','north_dunland'),('minas_morgul','north_ithilien'),('minas_morgul','south_ithilien'))}
kind=lambda o:'river' if o['river']>.5 and key(o['a'],o['b']) not in not_river else o['kind']
json.dump({'size':size,'labels':at,'outlines':sh,'borders':[[o['a'],o['b'],kind(o),[v for p in o['pts'] for v in p]] for o in out]},open(P+'src/data/shapes.json','w'),separators=(',',':'))
print('border lines',len(out),'points',sum(len(o['pts']) for o in out),'bytes',os.path.getsize(P+'src/data/shapes.json'))
print(collections.Counter(kind(o) for o in out))
