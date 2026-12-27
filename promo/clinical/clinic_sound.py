"""Sound for the clinical cut. Very little of it: room air, singing glass, a slow pulse, a few drops with long tails.
Four nutrients are four glass tones. They enter one by one with the four breaths of colour, drift apart as four lines, and slide into one note when the rings line up."""
import sys, os; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(1,os.path.join(HERE,'../film'))
import sys; ARG=sys.argv[1:]; sys.argv=['x']
import argparse
import numpy as np, math, os
from scipy.ndimage import map_coordinates
import sound as S
from sound import sos, sosfilt, put, hz, m, hiss, thump, drop, wind, read, SINGING, TAU, SR
import clinic as K
LEN=K.DUR; S.N=N=int(SR*(LEN+3)); S.T_=T_=np.arange(N)/SR; S.BUS.clear(); S.BUS.update({k:np.zeros((2,N)) for k in ('hit','drops','air','glass','drone','ticks','ping')}); BUS=S.BUS
sm=K.sm; clamp=K.clamp; still=lambda t:0.0
T_LET=K.at_ms(48.5); T_HIT=K.at_ms(62.6); B0=K.CUT[0]+.95; GAP=1.05; C0=K.CUT[1]; D0=K.CUT[2]; LOCK=C0+3.62
def curve(fn, n=240): g=np.arange(0,N,n); return np.interp(np.arange(N),g,[fn(k/SR) for k in g])
_g={}
def bowl(which='ambi_glass_rub', f0=739.5):
    if which not in _g: x=read(SINGING+which+'.flac')[int(.3*SR):]; x=sosfilt(sos('highpass',160),x); _g[which]=x/np.sqrt((x**2).mean())
    return _g[which],f0
def sing(pitch, level, pan, gain, body=.55, start=0.0):
    """One wet finger on one glass, for the whole film. pitch (Hz), level and pan are functions of time. A pure tone under it keeps it clear."""
    x,f0=bowl(); p=curve(pitch,64); lv=curve(level)
    # two readers half a loop apart, cross-faded, so the recording never shows its end
    L_=len(x)-SR*2; a=np.cumsum(p/f0)+start*SR; r1=a%L_; r2=(a+L_/2)%L_; w=.5-.5*np.cos(TAU*r1/L_); y=map_coordinates(x,[r1],order=3,mode='nearest')*np.sqrt(w)+map_coordinates(x,[r2],order=3,mode='nearest')*np.sqrt(1-w)
    ph=TAU*np.cumsum(p)/SR; tone=np.sin(ph)+.10*np.sin(2*ph+.4)+.035*np.sin(3*ph+1.1); y=(1-body)*y*.8+body*tone*1.15; q=(np.clip(curve(pan),-1,1)+1)*math.pi/4; BUS['glass']+=gain*lv*y*np.stack([np.cos(q),np.sin(q)])
def deep(t, f0, f1, dec, gain, bus='hit'):
    n=np.arange(int(dec*7*SR))/SR; p=f1+(f0-f1)*np.exp(-n/.05); w=TAU*np.cumsum(p)/SR; x=(np.sin(w)+.34*np.sin(2*w+.3)*np.exp(-n/(dec*.6))+.16*np.sin(3*w+.8)*np.exp(-n/(dec*.35)))*(1-np.exp(-n/.012))*np.exp(-n/dec); put(bus,x,t,0,gain)
def ping(t, note, gain, dec=.55, pan=0.0):
    """A lab instrument somewhere in the next room: one pure tone, soft at the front."""
    n=np.arange(int(dec*7*SR))/SR; f=hz(m(note)); put('ping',(np.sin(TAU*f*n)+.12*np.sin(TAU*2.004*f*n))*(1-np.exp(-n/.010))*np.exp(-n/dec),t,pan,gain)
def breath(t, length, gain, pan=0.0):
    """Air drawn in slowly and let go."""
    e=lambda x:(sm((x-t)/(length*.42))*(1-sm((x-t-length*.42)/(length*.58)))) if t<x<t+length else 0.0
    wind(e,lambda x:620*2**(1.1*sm((x-t)/(length*.45))*(1-.8*sm((x-t-length*.42)/(length*.58)))),.55,lambda x:pan,gain)
def score():
    # the room: still air, and a very low hum that is felt more than heard
    room=lambda t: sm(t/2.2)*(1-.55*sm((t-B0+.9)/.8)*(1-sm((t-C0+.2)/.9)))*(1-sm((t-LEN+1.0)/1.4))
    wind(lambda t:room(t)*(1+.12*math.sin(1.3*t)),lambda t:760+120*math.sin(.7*t),1.25,still,.0070); wind(lambda t:room(t)*.9,lambda t:6200,.5,lambda t:.35*math.sin(.5*t),.0021)
    t=T_; low=curve(lambda s:sm(s/3.0)*(1-sm((s-LEN+1.6)/1.9)))
    for fr,g,d in ((hz(m('F#2')),.0125,.07),(hz(m('C#3')),.0085,.11),(hz(m('F#3')),.0045,.13),(hz(m('B3')),.0026,.05)):
        for s,o in ((0,-.13),(1,.13)): BUS['drone'][s]+=g*low*(np.sin(TAU*(fr+o)*t+s)+.30*np.sin(TAU*2*(fr+o)*t))*(1+.25*np.sin(TAU*d*t+2*s))
    ping(.45,'F#6',.0075,.40,-.25); ping(LOCK,'F#6',.012,.60,.10); ping(LEN-1.75,'F#6',.0055,.45,.25)
    # 1. the drop: one high glass note gets thinner with the neck and stops the instant the drop lets go; then nothing; then one deep, slow landing
    e4=hz(m('E5')); neck=lambda t:clamp((t-.3)/(T_LET-.3)); sing(lambda t:e4*2**(.55*neck(t)**3/12),lambda t:sm((t-.15)/1.3)*(.55+.45*neck(t)**2)*(1.0 if t<T_LET-.012 else math.exp(-(t-T_LET+.012)/.020)),lambda t:.12*math.sin(1.7*t),.034,.5)
    drop('drip4',T_LET,1.4,.080,.05); drop('blip3',T_LET+.004,1.7,.050,-.05)
    wind(lambda t:clamp((t-T_LET-.1)/(T_HIT-T_LET-.1))**2.2 if t<T_HIT else 0.0,lambda t:900-420*clamp((t-T_LET)/(T_HIT-T_LET)),.6,still,.020)
    deep(T_HIT,96,hz(m('F#1')),.55,.21); deep(T_HIT,190,hz(m('F#2')),.24,.15); drop('deep',T_HIT+.02,.50,.24,-.12); drop('plop1',T_HIT+.05,.46,.29,.08); drop('splash',T_HIT,.55,.12,0); drop('crown',T_HIT+.10,.45,.06,.2); put('drops',hiss(1500,7000,.004,.05),T_HIT,0,.05)
    for k,(d,sp,g,p,w) in enumerate(((.62,.55,.16,-.45,'drip1'),(.90,.62,.11,.5,'drip5'),(1.24,.50,.08,-.2,'blip1'))): drop(w,T_HIT+d,sp,g,p)
    # 2. under water: the pearl arrives, then four breaths. each is a soft pulse and one more glass tone, light to dark
    deep(K.CUT[0]+.30,66,hz(m('F#1')),.40,.12); NOTES=('E5','B4','F#4','C#4'); pans=(-.45,.40,-.18,.12)                                        # fiber, carbs, fats, protein
    meet=hz(m('F#4'))
    for k in range(4): breath(B0+GAP*k-.12,1.25,.0125,pans[k]*.7)
    for k in range(4):
        b=B0+GAP*k; deep(b+.10,62,hz(m('F#1')),.30,.19-.012*k); deep(b+.38,58,hz(m('F#1')),.22,.075); drop(('plop3','plop2','plop1','round')[k],b+.16,(.42,.36,.31,.26)[k],.15,pans[k])
        f0=hz(m(NOTES[k]))
        def pitch(t,k=k,f0=f0):
            g=K.smer((t-C0-1.05)/(LOCK-C0-1.05)); return f0*(meet/f0)**g*2**(.10*(1-g)*math.sin(1.1*t+k)/12)                     # the space between the notes is the space between the lines
        level=lambda t,b=b: (sm((t-b-.05)/1.5)*(.80-.20*sm((t-C0+.9)/.8)+.32*sm((t-C0-.3)/1.4)))*(1-.22*sm((t-C0-2.2)/1.2))*(1-sm((t-LOCK-.05)/(1.6))) if t>b else 0.0
        sing(pitch,level,lambda t,k=k:pans[k]*(1+.9*sm((t-C0)/.8))*(1-K.smer((t-C0-1.05)/(LOCK-C0-1.05))),(.019,.023,.025,.028)[k],.62,start=.7*k)
    for n,(a,u,r,t0,_) in enumerate(K.BUB): drop(('blip1','blip2','drip0','blip3','drip4')[n%5],K.CUT[0]+t0+.02,(.0032/r)**.6*1.25,.030+6*r,.5*math.cos(a))
    # 3. the four lines meet: a small tap of glass on glass, very quiet, and one long note
    drop('tap1',LOCK,.62,.22,.0,note='F#5',bus='ticks'); drop('tap3',LOCK+.03,.5,.10,.15,note='C#6',bus='ticks'); deep(LOCK,72,hz(m('F#1')),.45,.17)
    # 4. the tray: the band of focus is a breath of air crossing from left to right; a tiny tick for every day it passes
    e=lambda t:clamp((t-D0-.15)/3.95); s0=lambda t:K.mixv(-2.05,2.35,.55*e(t)+.45*K.smer(e(t)))
    wind(lambda t:sm((t-D0-.2)/.8)*(1-sm((t-D0-3.2)/.9)) if t>D0 else 0.0,lambda t:1500+700*math.sin(2.2*(t-D0)),.45,lambda t:clamp(s0(t)/1.9,-1,1),.0085)
    tt=np.linspace(D0,D0+4.4,2000); th=math.tan(math.atan(6.8/2/9)); rr=np.random.RandomState(3); ph=math.radians(20)
    for (i,j),_v in K.PLAN.items():
        if abs(j)>1 or abs(i)>3: continue
        x=i*2.42; y=-j*2.42; s=(x*math.cos(ph)+y*math.sin(ph))/8.91/th; h=np.array([s0(q) for q in tt]); w=np.flatnonzero(h>=s)
        if len(w): drop(('tap0','tap2','tap4','drip0','blip1')[(i*3+j)%5],float(tt[w[0]])+rr.uniform(-.01,.02),1.0,.030 if (i,j)!=(0,0) else .06,clamp(x/7,-.9,.9),note=('E7','B6','C#7','F#6','F#7')[(i+2*j)%5],bus='ticks')
    sing(lambda t:hz(m('E5'))*(1+.0008*math.sin(2.3*t)),lambda t:sm((t-D0-.6)/1.6)*(1-sm((t-LEN+1.5)/1.7)) if t>D0 else 0.0,lambda t:.2*math.sin(.9*t),.019,.6,start=2.); sing(lambda t:hz(m('B4'))*(1+.0008*math.sin(1.9*t)),lambda t:sm((t-D0-1.6)/1.5)*(1-sm((t-LEN+1.3)/1.7)) if t>D0 else 0.0,lambda t:-.3,.016,.6,start=3.)
    # one last drop, far away
    drop('plop1',LEN-.95,.60,.24,.0); drop('deep',LEN-.93,.66,.11,.1); deep(LEN-.95,110,hz(m('F#2')),.24,.12)
LEVEL=dict(hit=1.0,drops=1.0,air=1.0,glass=1.0,drone=1.0,ticks=1.0,ping=1.0); SEND=dict(ping=(.0,.85),hit=(.05,.16),drops=(.12,.42),air=(0,.10),glass=(.0,.50),drone=(0,.05),ticks=(.10,.55))
def mix(keep):
    dry,a,b=np.zeros((2,N)),np.zeros((2,N)),np.zeros((2,N))
    for k in keep: x=BUS[k]*LEVEL[k]; dry+=x; a+=SEND[k][0]*x; b+=SEND[k][1]*x
    y=dry+1.6*S.wet(a,S.room((.5,.6,.7,.7,.6,.45,.3),.006,1))+1.7*S.wet(b,S.room((3.0,3.6,4.0,3.8,3.0,2.0,1.1),.034,2)); y=sosfilt(sos('highpass',28),y); y+=.7*sosfilt(sos('highpass',2400,1),y); return (y*np.clip(T_/.03,0,1)*np.where(T_<LEN-.55,1,np.cos(np.clip((T_-LEN+.55)/.54,0,1)*math.pi/2)**2))[:,:int(round(SR*LEN))]
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('-o',default='clinic.wav'); ap.add_argument('--stems'); ap.add_argument('--lufs',type=float,default=-18.0); a=ap.parse_args(ARG); score(); print('lets go %.2f, lands %.2f, breaths from %.2f, lines %.2f, lock %.2f, tray %.2f'%(T_LET,T_HIT,B0,C0,LOCK,D0)); print(S.master(mix(BUS),a.o,a.lufs))
    if a.stems:
        os.makedirs(a.stems,exist_ok=True)
        for k in BUS: S.save(mix((k,)),f'{a.stems}/{k}.wav')
