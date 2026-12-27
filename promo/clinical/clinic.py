"""Peckish, the clinical cut: a drop, a pearl, a colour, four lines, a tray. No text. Every frame is a function of time alone."""
import sys, os; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(1,os.path.join(HERE,'../film'))
import sys; ARG=sys.argv[1:]; sys.argv=['x']
import argparse, subprocess
from shot_drop import *; from shot_slips import shotc, slipmaps, heal, pearl_r; import shot_tray as TR
from shot_tray import softer, tray, spread
from scipy.interpolate import PchipInterpolator
clamp=lambda x,a=0.,b=1.:max(a,min(b,x)); sm=lambda x:(lambda q:q*q*(3-2*q))(clamp(x)); smer=lambda x:(lambda q:q*q*q*(q*(6*q-15)+10))(clamp(x)); mixv=lambda a,b,t:a+(b-a)*t
CUT=(4.75,10.05,14.85); X=.50; DUR=19.5; INK=HERE+'/ink/deep'
SPEED=PchipInterpolator([0,1.0,2.0,2.7,3.3,4.2,5.0,6],[17,21,15,12,14,15,21,24]); _t=np.linspace(0,6,3001); _m=np.concatenate([[0],np.cumsum((SPEED(_t[1:])+SPEED(_t[:-1]))/2*np.diff(_t))])+6.0
ms_at=lambda t:float(np.interp(t,_t,_m)); at_ms=lambda m:float(np.interp(m,_m,_t))
def blur(t, a0, a1, b0, b1):
    """How far out of focus: 1 at the ends of a shot, 0 in between."""
    return max(1-smer((t-a0)/(a1-a0)), sm((t-b0)/(b1-b0))**1.5 if t>b0 else 0.)
def grainless(im, coc): return softer(im,np.full(im.shape[:2],min(coc*.11,7.9),np.float32)) if coc>4 else im
def A(t, W, H, spp, seed):
    b=blur(t,-.35,1.75,CUT[0]-.35,CUT[0]+X); m=ms_at(t); dist=mixv(1.34,1.22,smer(t/5.2)); tz=mixv(.425,.235,smer((t-1.15)/3.0)); lens=mixv(.035,.12,b); foc=-.62*b; fov=20
    im=shota(m,ms_at(t+1/120),dist=dist,tz=tz,fov=fov,lens=lens,foc=foc,W=W,H=H,spp=spp,seed=seed,raw=True); im=grainless(im,lens*abs(foc)/(dist+foc)*H/(2*dist*math.tan(math.radians(fov/2)))); w=.55*(1-sm(t/1.0)); return im*(1-w)+w
RB=np.random.RandomState(11); BUB=[(RB.uniform(0,6.283),RB.uniform(-.2,.95),RB.uniform(.0013,.0034),RB.uniform(.35,4.6),RB.uniform(0,6.28)) for _ in range(20)]
def bubbles(q, pz):
    """Tiny bubbles let go of the pearl and climb."""
    out=[]
    for a,u,r,t0,f in BUB:
        s=q-t0; v=.022+9.0*r
        if s<-.6: continue
        g=sm((s+.6)/.6); c=math.sqrt(max(0,1-u*u)); R=PR+r*.8; x,y,z=R*c*math.cos(a),R*c*math.sin(a),R*u+pz
        if s>0: h=v*(s-.25*(1-math.exp(-s/.25))); z+=h; x+=.0016*math.sin(7*s+f)*min(1,s*2)+.15*h*math.cos(a)*c; y+=.15*h*math.sin(a)*c
        if z<.20: out.append((x,y,z,z+(v/120 if s>0 else 0),r*g))
    return out
def B(t, W, H, spp, seed):
    q=t-CUT[0]; b=blur(q,-.1,1.15,CUT[1]-CUT[0]-.30,CUT[1]-CUT[0]+X); pz=lambda s:.17*math.exp(-s/.42); k=int(round((q-.95)*60)); fh=mixv(.42,.355,smer(q/6)); dist=1.6; lens=mixv(.055,.16,b); foc=-.55*b
    m=load(f'{INK}/{k:04d}') if 0<=k else None
    im=shot(m,W=W,H=H,spp=spp,dist=dist,fh=fh,dz=mixv(-.045,-.118,smer((q-.6)/4.8)),az=mixv(-9,9,q/6),lens=lens,foc=foc,pz=pz(q),pz1=pz(q+1/120),bub=bubbles(q,pz(q)),seed=seed,raw=True); return grainless(im,lens*abs(foc)/(dist+foc)*H/fh)
_S={}
def slip_map(N):
    if N not in _S: _S[N]=slipmaps(HERE+'/ink/meal.npy',N=N)
    return _S[N]
def Cc(t, W, H, spp, seed):
    q=t-CUT[1]; D=CUT[2]-CUT[1]; b=blur(q,-.1,1.0,D-.55,D+X-.1); r=smer((q-.85)/2.75); el=mixv(.0,89.95,r); gap=mixv(.165,.004,smer((q-1.5)/2.2)); dist=2.6; fov=mixv(25.5,28.6,smer(q/3.4))-1.1*sm((q-3.2)/2.2); lens=mixv(mixv(.05,.03,r),.17+.08*r,b); foc=-(.75+.15*r)*b
    im=shotc(slip_map(1400 if H>800 else 700),el,gap,hw=.52,dist=dist,fov=fov,az=mixv(-16,16,sm(q/6.4)),lens=lens,foc=foc,W=W,H=H,spp=spp,seed=seed,raw=True); return grainless(im,lens*abs(foc)/(dist+foc)*H/(2*dist*math.tan(math.radians(fov/2))))
PLAN=tray(seed=5); _in=sorted((q for q in PLAN if abs(q[0])<4 and abs(q[1])<2),key=lambda q:(q[1],q[0])); _nr={q:k for k,q in enumerate(_in)}                                # 21 days in the middle; the far edges, always out of focus, repeat them
PLAN={q:(_nr.get(q,(q[0]*5+q[1]*3+8)%21),v[1]) for q,v in PLAN.items()}; PLAN[0,0]=('one','Petri blue'); _D={}
def hero(): a=np.load(HERE+'/ink/meal.npy'); return heal(a,[(0,0,pearl_r(.463,1.24/a.shape[1]))],.62)
def day_src(d):
    if d not in _D: _D[d]=spread(hero()) if d=='one' else np.load(f'{HERE}/ink/days/{d}.npy')
    return _D[d]
def Dd(t, W, H, spp, seed):
    q=t-CUT[2]; e=clamp((q-.15)/3.95); s0=mixv(-2.05,2.35,.55*e+.45*smer(e)); im=TR.shotd(PLAN,day_src,cx=mixv(-.45,.45,q/5),cy=mixv(.18,-.12,q/5),fh=mixv(6.3,7.3,smer(q/5)),s0=s0,ang=20,lens=1.05,W=W,H=H,spp=spp,seed=seed,raw=True); w=sm((q-3.55)/.85); return im*(1-w)+w
SHOTS=(A,B,Cc,Dd); MORE=(1.12,1.75,2.25,.75)                                              # samples each shot needs, against --spp
def film(t, W, H, spp, seed=1):
    k=sum(t>=c for c in CUT)
    if k and t<CUT[k-1]+X: w=sm((t-CUT[k-1])/X); n=lambda k:max(6,int(spp*.75*MORE[k])); return SHOTS[k-1](t,W,H,n(k-1),seed)*(1-w)+SHOTS[k](t,W,H,n(k),seed+7)*w
    return SHOTS[k](t,W,H,max(6,int(spp*MORE[k])),seed)
def finish(im):
    """Print it like a bright lab photograph: a trace of glow, a soft shoulder, white stays white."""
    from scipy.ndimage import gaussian_filter
    x=np.minimum(np.maximum(im,0),1.6); s=x.shape[0]/1080; g=gaussian_filter(x[::4,::4],(9*s,9*s,0),truncate=2.5); g=np.repeat(np.repeat(g,4,0),4,1)[:x.shape[0],:x.shape[1]]; g=gaussian_filter(g,(3,3,0),truncate=2); x=x*.90+g*.10; k=.86; hi=x>k; x[hi]=k+(1.02-k)*(1-np.exp(-(x[hi]-k)/(.55*(1.02-k)))); return x*(1/.9874)
def print8(im, seed=0): x=np.clip(finish(im),0,1)**(1/2.2)*255; n=np.random.RandomState(seed).random_sample(im.shape[:2]+(1,)).astype(np.float32); return np.clip(x+n,0,255).astype(np.uint8)
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('--stills'); ap.add_argument('--range',nargs=2,type=float,default=(0,DUR)); ap.add_argument('--size',default='1920x1080'); ap.add_argument('--spp',type=int,default=32); ap.add_argument('--fps',type=int,default=60); ap.add_argument('--cols',type=int,default=4); ap.add_argument('--crf',default='13'); ap.add_argument('--master',action='store_true',help='keep every pixel, for joining parts later'); ap.add_argument('-o',default='clinic.mp4'); a=ap.parse_args(ARG); W,H=map(int,a.size.split('x'))
    if a.stills:
        ims=[]
        for t in map(float,a.stills.split(',')): t1=time.time(); ims.append(print8(film(t,W,H,a.spp))); print(f'{t:.2f}s took {time.time()-t1:.2f}',flush=True)
        while len(ims)%a.cols: ims.append(np.full_like(ims[0],255))
        Image.fromarray(np.vstack([np.hstack(ims[i:i+a.cols]) for i in range(0,len(ims),a.cols)])).save(a.o); sys.exit()
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(a.fps),'-i','-']+(['-c:v','libx264rgb','-preset','ultrafast','-crf','0'] if a.master else ['-c:v','libx264','-preset','medium','-crf',a.crf,'-pix_fmt','yuv420p','-x264-params','colorprim=bt709:transfer=bt709:colormatrix=bt709','-vf','scale=out_color_matrix=bt709','-movflags','+faststart'])+[a.o],stdin=subprocess.PIPE); t0=time.time(); n0,n1=int(round(a.range[0]*a.fps)),int(round(a.range[1]*a.fps))
    for n in range(n0,n1):
        p.stdin.write(print8(film(n/a.fps,W,H,a.spp,seed=n+1),n).tobytes())
        if (n-n0)%30==29: print(n+1,'of',n1,round(time.time()-t0,1),flush=True)
    p.stdin.close(); p.wait(); print('done',round(time.time()-t0,1))
