"""The pearl in deep water, colour bleeding out of it."""
import sys, os; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(1,os.path.join(HERE,'../film'))
import sys, math, time; A=sys.argv[1:]; sys.argv=['x']
import numpy as np
from core import *; from film import MAT, out8
from PIL import Image
Z0=1.0; PR=.036
def inks(gain=1.0, white=.5, pal='Petri blue', deep=1.0):
    P=np.array(PAL[pal]['r']).reshape(4,3); P=np.maximum(P,4e-4)**deep; lum=P@[.2126,.7152,.0722]; sig=-np.log(P)*(1-.6*lum)[:,None]*gain; ks=white*(.45+.8*lum)[:,None]; S=sig+ks; return S, P*ks/S
def load(path):
    f=open(path,'rb'); b=np.fromfile(f,np.int32,6)
    if not b[1]: return None
    sh=(b[1]-b[0],b[3]-b[2],b[5]-b[4]); n=int(np.prod(sh)); return b,np.fromfile(f,np.uint8,n).reshape(sh),np.fromfile(f,np.uint8,n).reshape(sh)
def put(f, m, pz=0., k=40., sk=38., res=800, hw=.18, bot=.42, steps=56, amb=.5, top=.3, bt=.2, **ink):
    q=f.dye; q.on=2; q.nx=0
    if m is None: return None
    b,c,h=m; nz,ny,nx=c.shape; o=np.empty(c.shape,np.uint32); L.api_dye(c.ctypes.data,h.ctypes.data,nx,ny,nz,sk/res,o.ctypes.data); q.nx,q.ny,q.nz=nx,ny,nz; q.steps=steps; q.cx=(b[4]+b[5])/2/res-hw; q.cy=(b[2]+b[3])/2/res-hw; q.hw=nx/2/res; q.hy=ny/2/res; q.z0=Z0-bot+b[0]/res+pz; q.z1=Z0-bot+b[1]/res+pz; q.k=k; q.amb,q.top,q.bot=amb,top,bt; S,J=inks(**ink); q.S[:]=S.ravel(); q.J[:]=J.ravel(); q.m=o.ctypes.data; return o
def shot(m, W=960, H=540, spp=32, dist=1.6, fh=.40, dz=-.10, lens=.05, foc=0, dx=0, pz=0, pz1=None, az=0., bub=(), shade=.10, seed=1, raw=False, **kw):
    f=frame(W,H,spp,seed); fov=2*math.degrees(math.atan(fh/2/dist))
    a=math.radians(az)
    for c in (f.c0,f.c1): look(c,(dx+dist*math.sin(a),dist*math.cos(a),Z0+dz),(dx,0,Z0+dz),fov)
    f.focus=dist+foc; f.lens=lens; f.pearl=1; f.shadeK=shade; f.nfly=1; b=f.fly[0]; b.x0=b.x1=b.y0=b.y1=0; b.z0=Z0+pz; b.z1=Z0+(pz if pz1 is None else pz1); b.r=PR; b.kind=0; keep=put(f,m,pz=pz,**kw)
    for i,(x,y,z,z1,r) in enumerate(bub[:23]): q=f.fly[1+i]; q.x0=q.x1=x; q.y0=q.y1=y; q.z0=Z0+z; q.z1=Z0+z1; q.r=r; q.kind=2; f.nfly=2+i
    d=DishU(); arr=(DishU*1)(); C.memmove(C.byref(arr[0]),C.byref(d),C.sizeof(DishU)); arr[0].x0=arr[0].x1=50; arr[0].s=1; im=trace(f,arr); return im if raw else out8(im)
