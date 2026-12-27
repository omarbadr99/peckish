"""A clear drop with a pearl inside it, letting go of a glass tip."""
import sys, os; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(1,os.path.join(HERE,'../film'))
from shot_ink import *
from dropset import *
SD=Drop(HERE+'/drop/drop.bin'); ZW=.022+2.55*MM; ZT=SD.z(11.2)
def low(ms):
    """Lowest point of the hanging or falling liquid."""
    c=SD.raw[min(int(np.searchsorted(SD.t,ms)),len(SD.t)-1)][:,0]; k=np.where((c[:-1]>0)&(c[1:]<=0))[0]; k=k[(k+1)*.05>2.75]
    if not len(k): return None
    i=k[0]; return SD.z((i+.5+c[i]/(c[i]-c[i+1]))*.05)
LOW=[]
for ms in np.arange(0,66,.5):
    b=low(ms)
    if b is None or (LOW and b>LOW[-1][1]+.02): break                      # the drop has met the water
    LOW.append((ms,b))
LOW=np.array(LOW); TOUCH=float(LOW[-1,0])
from scipy.interpolate import UnivariateSpline
_ls=UnivariateSpline(LOW[:,0],LOW[:,1],k=4,s=1e-6*len(LOW)); GAP=.012
def pearlz(ms):
    """The pearl rides low in the drop, then sinks on through the water and slows down."""
    t0=TOUCH-1.0
    if ms<=t0: return float(_ls(ms))+PR+GAP
    z0,v=float(_ls(t0))+PR+GAP,-float(_ls.derivative()(t0)); end=.022+PR+.004; tau=(z0-end)/v; return z0-(z0-end)*(1-math.exp(-(ms-t0)/tau))
def shota(ms, ms1=None, el=3.0, dist=1.3, fov=20, tz=.33, W=960, H=540, spp=32, lens=.035, foc=0, seed=1, raw=False, pearl=1.0, hor=.95, dx=0, crop=None):
    f=frame(W,H,spp,seed); f.zw=ZW; e=math.radians(el)
    for c in (f.c0,f.c1): look(c,(dx,dist*math.cos(e),tz+dist*math.sin(e)),(dx,0,tz),fov)
    f.focus=dist+foc; f.lens=lens; f.horizon=hor; f.caus=.02; f.pearl=pearl; f.dye.on=0; f.aoK=.7
    z=f.z; z.on=1; z.nr,z.nz=SD.nr,SD.nz; z.rb=SD.nr*SD.dx-.004; z.ra=.26; z.tz0=SD.zf; z.z1=1.3; z.dx=SD.dx; z.zt=ZT; z.ro=.6*MM; z.ri=.40*MM; z.tp=.10; z.mk=1
    ms1=ms if ms1 is None else ms1; a=SD.at(ms); b=SD.at(ms1); z.p0=a.ctypes.data; z.p1=b.ctypes.data; z.b.x0=z.b.x1=0; z.b.y0=z.b.y1=0; z.b.z0,z.b.z1=pearlz(ms),pearlz(ms1); z.b.r=PR
    m,d=water0(); arr=(DishU*1)(); C.memmove(C.byref(arr[0]),C.byref(d),C.sizeof(DishU)); im=trace(f,arr); return im if raw else out8(im)
_W=[]
def water0():
    if not _W: m=pigment(make_pig('Petri blue',MAT,[],[],px=1/400),512); d=DishU(); dish(d,m,'Petri blue',MAT,[]); _W.extend([m,d])
    return _W
