"""A tray of days from straight above: soft dots of colour, and one narrow band of focus that passes over them."""
import sys, os; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(1,os.path.join(HERE,'../film'))
from shot_ink import *
from shot_slips import heal, pearl_r
import os, glob
from scipy.ndimage import zoom, gaussian_filter
from film import PALS_OK, kin, bead_r
PAD=2.42; MON=DATA['month']
HERO=dict(DATA['heroes']['1']['steps'][0]['cols'][0],x=0.,y=0.)
def day_of(day): return MON[day] if day!='one' else dict(cols=[HERO],thr=[],mat=MAT)
def spread(a, hw=.62, N=384):
    """The hero meal was made in its own small window; put it in the middle of a whole dish."""
    from scipy.ndimage import map_coordinates
    n=a.shape[1]; x=((np.arange(N)+.5)*2/N-1+hw)*n/(2*hw)-.5; g=np.meshgrid(x,x,indexing='ij'); return np.stack([map_coordinates(gaussian_filter(v,.4*n/(2*hw)*2/N),g,order=1,cval=0) for v in a]).astype(np.float32)
def daymap(a, day, pal, N=384, k=26., white=.5, bg=.10):
    n=a.shape[1]; a=heal(a,[(c['x'],c['y'],pearl_r(c['R'],2/n)) for c in day_of(day)['cols']],1.) if day!='one' else a
    if n!=N: a=np.stack([np.clip(zoom(v,N/n,order=3,mode='nearest',grid_mode=True),0,None) for v in a])
    S,J=inks(white=white,pal=pal); w=np.moveaxis(a,0,-1)[...,None]*k*S[None,None]; s=w.sum(2); j=(w*J[None,None]).sum(2)/np.maximum(s,1e-6); m=np.zeros((1,N,N,8),np.float32); base=-np.log(np.maximum(np.array(PAL['Petri blue']['bg']),.003))*bg
    m[0,...,:3]=s+base; m[0,...,3:6]=j*(s/np.maximum(s+base,1e-6)); m[0,...,6]=1
    if len(day_of(day)['cols'])>1: d=day_of(day); m[0,...,7]=pigment(make_pig(pal,d['mat'],d['cols'],d['thr'],px=1/500),N,maps=1)[0,...,7]
    return m,base
# the cool half of the palettes, in three families: on white the others read as fruit, not as samples
LAB={'Deep teal':0,'Pond':0,'Lagoon':0,'Sunflower':1,'Midnight bloom':1,'Blue petal':1,'Violet ink':2,'Cobalt':2}
def tray(seed=2, cols=4, rows=2):
    """Which day and which colour goes where. Dishes side by side never share a family, and no colour touches itself."""
    rnd=np.random.RandomState(seed); out={}; k=0
    for j in range(-rows,rows+1):
        for i in range(-cols,cols+1):
            near={out[q][1] for q in ((i-1,j),(i,j-1),(i-1,j-1),(i+1,j-1),(i-2,j)) if q in out}; fam={LAB[out[q][1]] for q in ((i-1,j),(i,j-1)) if q in out}; left=[q for q in LAB if q not in near and LAB[q] not in fam] or [q for q in LAB if q not in near]; used=[v[1] for v in out.values()]; few=min(used.count(q) for q in left); out[i,j]=(k,str(rnd.choice([q for q in left if used.count(q)==few]))); k+=1
    return out
MAPS={}
def getmap(day,pal,src,N,**kw):
    key=(day,pal,N)
    if key not in MAPS: MAPS[key]=daymap(src(day),day,pal,N,**kw)
    return MAPS[key]
def shotd(plan, src, cx=0, cy=0, h=9.0, fh=7.0, lens=1.1, tilt=1.0, ang=20., s0=0., edge=.35, W=960, H=540, spp=32, seed=1, raw=False, N=384, tableK=.30, aoK=.75, floorK=.22, solo=False, roll=0, behind='Petri blue', **kw):
    f=frame(W,H,spp,seed); fov=2*math.degrees(math.atan(fh/2/h)); ph=math.radians(ang); th=math.tan(math.radians(fov)/2)
    for c in (f.c0,f.c1): look(c,(cx,cy+1e-3*h,h),(cx,cy,0),fov,roll=roll)
    z=.09; D0=h-z; f.lens=lens; f.tfx=tilt*math.cos(ph); f.tfy=tilt*math.sin(ph); f.focus=D0*(1+tilt*s0*th); f.pearl=1; f.tableK=tableK; f.aoK=aoK; f.floorK=floorK; f.zw=.088; f.dye.on=0; f.caus=.01; f.glare=.02; f.nl=0
    # the line where the band is, in the world: screen right is +x, screen up is -y
    rx,ry=np.array(f.c0.r[:2]),np.array(f.c0.u[:2]); dv=rx*math.cos(ph)+ry*math.sin(ph); dv=dv/np.linalg.norm(dv); P=np.array([cx,cy])+dv*(s0*th*D0); R=60.; far=P-dv*R
    use=[]; hw=fh/2*W/H
    for (i,j),(day,pal) in plan.items():
        x,y=i*PAD,j*PAD; ex=lens*abs(tilt)*(abs(x-cx)/D0+abs(y-cy)/D0+abs(s0)*th)+1.3
        if abs(x-cx)<hw+ex and abs(y-cy)<fh/2+ex: use.append((x,y,day,pal))
    arr=(DishU*len(use))()
    for q,(x,y,day,pal) in enumerate(use):
        d=arr[q]; D=day_of(day); mat=D['mat']; m,base=getmap(day,pal,src,N,**kw); mb,_=getmap(day,behind,src,N,**kw); dish(d,m,pal,mat,D['cols'],x=x,y=y); d.bg[:]=base; d.bgB[:]=base; d.mapB=mb.ctypes.data; S,J=thread_ink(behind,mat); d.thSB[:]=S; d.thJB[:]=J; d.fx,d.fy=far-np.array([x,y]); d.fr=R; d.fw=edge
        for i,c in enumerate(D['cols']): r=bead_r(c['R'])*1.0; b=d.b[i]; b.r=r; b.z0=b.z1=max(.022+r,.088+.022-r)
    im=trace(f,arr)
    # grain in blurred parts: a light blur, always much smaller than the blur the lens already gives
    yy,xx=np.mgrid[0:H,0:W]; nx=(2*(xx+.5)/W-1)*W/H*th; ny=(1-2*(yy+.5)/H)*th; s=nx*math.cos(ph)+ny*math.sin(ph); coc=lens*abs(tilt)*np.abs(s-s0*th)/(1+tilt*s0*th)*H/fh; im=softer(im,.13*coc); return im if raw else out8(im)
def softer(im, sg, lv=(0,1,2,4,8)):
    st=[im]+[gaussian_filter(im,(v,v,0),truncate=2.5) for v in lv[1:]]; out=np.zeros_like(im); sg=np.clip(sg,0,lv[-1]-1e-3); k=np.clip(np.searchsorted(lv,sg,'right')-1,0,len(lv)-2)
    for i in range(len(lv)-1): w=(k==i)[...,None]; a=((sg-lv[i])/(lv[i+1]-lv[i]))[...,None]; out+=w*(st[i]*(1-a)+st[i+1]*a)
    return out.astype(np.float32)
