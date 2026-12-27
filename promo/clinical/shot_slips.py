"""Four thin lines in white. The camera rises, and they turn out to be the rings of one meal, each stained on its own slip of glass."""
import sys, os; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(1,os.path.join(HERE,'../film'))
from shot_ink import *
from scipy.ndimage import zoom
def heal(a, at, hw):
    """The pearl leaves a hole in the ink. Close it with the colour around it, mirrored inwards. at: x, y, pearl radius of each."""
    from scipy.ndimage import map_coordinates
    n=a.shape[1]; g=(np.arange(n)+.5)*2*hw/n-hw; X,Y=np.meshgrid(g,g); out=a.copy()
    for x,y,r in at:
        r0=max(r*1.5,r+3.2*hw/n*2); d=np.hypot(X-x,Y-y); j,i=np.nonzero(d<r0); e=np.maximum(d[j,i],1e-5); q=(r0+(r0-e)*.6)/e; px=(x+(X[j,i]-x)*q+hw)*n/(2*hw)-.5; py=(y+(Y[j,i]-y)*q+hw)*n/(2*hw)-.5
        for c in range(4): out[c,j,i]=map_coordinates(a[c],[py,px],order=1,mode='nearest')
    return out
pearl_r=lambda R,dx: max(min(max(R*.12,.0132),.045),1.6*dx)
def slipmaps(path, N=1024, k=26., hw=.62, pal='Petri blue', gains=(1,1,1,1), white=.5):
    a=np.load(path); n=a.shape[1]; a=heal(a,[(0,0,pearl_r(.463,2*hw/n))],hw)
    if n!=N: a=np.stack([np.clip(zoom(v,N/n,order=3,mode='nearest',grid_mode=True),0,None) for v in a])
    S,J=inks(white=white,pal=pal); M=np.zeros((4,N,N,8),np.float32)
    for i in range(4): M[i,...,:3]=a[i][...,None]*k*gains[i]*S[i]; M[i,...,3:6]=J[i]
    M[...,6]=1; return M
def shotc(M, el, gap, dist=2.6, fov=26, dz=0, az=0, lens=.03, foc=0, W=960, H=540, spp=32, seed=1, raw=False, slipE=.4, sh=.010, sr=.56, hw=.62, pr=.036, zp=0, a=1., order=(0,1,2,3), roll=0, shade=.0):
    f=frame(W,H,spp,seed); e,z,b=math.radians(el),Z0,math.radians(az)
    for c in (f.c0,f.c1): look(c,(dist*math.cos(e)*math.sin(b),dist*math.cos(e)*math.cos(b),z+dz+dist*math.sin(e)),(0,0,z+dz),fov,up=(-math.sin(b)*1e-3,-math.cos(b)*1e-3,1),roll=roll)
    f.focus=dist+foc; f.lens=lens; f.pearl=1; f.ns=4; f.sn=M.shape[1]; f.sr=sr; f.sh=sh; f.shw=hw; f.sm=M.ctypes.data; f.slipE=slipE; f.tableK=0; f.panel=.5; f.shadeK=shade; f.dye.on=0; f.nl=1; f.l[0].power=.8
    for i in range(4): s=f.sl[i]; s.z=z+(1.5-i)*gap; s.a=a; s.map=order[i]
    q=f.fly[0]; q.x0=q.x1=q.y0=q.y1=0; q.z0=q.z1=z+1.5*gap+sh/2+pr+zp; q.r=pr; q.kind=0; f.nfly=1; f.ndrop=0
    d=DishU(); arr=(DishU*1)(); C.memmove(C.byref(arr[0]),C.byref(d),C.sizeof(DishU)); arr[0].x0=arr[0].x1=50; arr[0].s=1; arr[0].map=M.ctypes.data; arr[0].mn=8; arr[0].nz=1; arr[0].mh=1; im=trace(f,arr); return im if raw else out8(im)
