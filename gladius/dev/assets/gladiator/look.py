# Preview of the packed game meshes with the finished textures (Cycles, about 20 s for three pictures):  python look.py <build dir> <set a|b|c> <out prefix>
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..')]
import numpy as np, pickle, preview as P, figure as F
from PIL import Image
G=sys.argv[1].rstrip('/')+'/'; q=pickle.load(open(G+'game.pkl','rb')); M={m['name']:m for m in q['out']}
which=sys.argv[2]; tint=dict(skin=(.80,.54,.40),plate=(.80,.58,.34),team=(.10,.25,.75),hair=(.22,.13,.08))
alb=np.asarray(Image.open(G+'gl_a.png')).astype(float)/255; orm=np.asarray(Image.open(G+'gl_m.png')).astype(float)/255; mk=np.clip(1-np.abs(orm[...,2]-.5)*4,0,1)[...,None]
def tex(name,c,metal=False):
    a=alb.copy(); 
    if metal: a=a*(1-mk)+a*mk*np.array(tint['plate'])
    else: a=a*(np.array(c)/.70 if name=='skin' else np.array(c)*1.0) if name!='cloth' else np.where(orm[...,2:3]>.5,a,a*np.array(c))
    f=G+'pv_%s.png'%name; Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).save(f); return f
T=dict(skin=tex('skin',tint['skin']),plate=tex('plate',None,True),cloth=tex('cloth',tint['team']),hair=tex('hair',tint['hair']))
mm=(np.clip(orm[...,2]*2,0,1)*255).astype(np.uint8); Image.fromarray(np.stack([(orm[...,0]*255).astype(np.uint8),(orm[...,1]*255).astype(np.uint8),mm],-1)).save(G+'pv_m.png')
HALF=('skin','eyes','cuirass','hair','beard','straps')
sets=dict(a=['skin','eyes','hair','straps','disc','discB','belt','buckle','cloth','flap']+['strip*']+['manU:R','manF:R','pauldron:R','bracer:L','armilla:L','greaveT:L','greaveS:R','wrap:R','sole:R','sole:L','sstraps:R','sstraps:L'],
          b=['skin','eyes','hair','beard','cuirass','belt','buckle','cloth','flap','strip*','pauldron:R','pauldron:L','bracer:L','bracer:R','greaveT:L','greaveT:R','sole:R','sole:L','sstraps:R','sstraps:L'], c=['skin','eyes','hair','beard'])
P.reset(620,900,14)
def add(n,S='R'):
    m=M[n]; v,nn,t=m['v'],m['n'],m['tri']
    if S=='L': v=v*[-1,1,1]; t=t[:,::-1]
    tx='skin' if n=='skin' else 'cloth' if n in('cloth','flap') else 'hair' if n in('hair','beard') else 'plate'
    P.add(dict(v=v,f=t,uv=m['uv'],uvloops=t,image=T[tx],normal=G+'gl_n.png',orm=G+'pv_m.png',smooth=True))
for s in sets[which]:
    n,_,S=s.partition(':')
    if n=='strip*': [add(x) for x in M if x.startswith('strip') and x!='straps']
    elif n in HALF: add(n,'R'); add(n,'L')
    else: add(n,S or 'R')
a=sys.argv[3]
for w,arg in dict(f=((0,.93,0),4.0,-24),b=((0,.93,0),4.0,152),c=((0,1.50,.0),1.5,-28)).items(): P.shot('%s-%s.png'%(a,w),*arg)
