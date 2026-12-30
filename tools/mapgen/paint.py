"""Painting primitives of the map generator: textures, sprites with soft shadows, footprints."""
import cv2
import numpy as np

W, H, K = 1920, 1280, 2          # layout in base px (the picture covers 400 x 267 world units), painted at K times that
OW, OH = W * K, H * K
TEX = {}
STYLE = "elwynn"

ell=lambda n:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(int(n),int(n)))

def noise(rng,scale,w=W,h=H):
    s=rng.random((h//scale+3,w//scale+3)).astype(np.float32)
    return cv2.resize(s,((w//scale+3)*scale,(h//scale+3)*scale),interpolation=cv2.INTER_CUBIC)[:h,:w]

def tiled(name,px,off=(0,0),turn=0):
    t=cv2.resize(TEX[name],(px,px),interpolation=cv2.INTER_AREA)
    if turn: t=np.rot90(t,turn)
    reps=(OH//px+3,OW//px+3,1)
    return np.tile(t,reps)[off[1]%px:off[1]%px+OH, off[0]%px:off[0]%px+OW]

def ell(n): return cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n))
def up(m): return cv2.resize(m.astype(np.float32),(OW,OH),interpolation=cv2.INTER_LINEAR)

def paint(canvas,tex,mask):
    a=mask[...,None]
    for y in range(0,OH,512):
        s=slice(y,y+512)
        canvas[s]=(canvas[s]*(1-a[s])+tex[s]*a[s]).astype(np.uint8)

def sink(spr,seed,band=.14,feather=.05):
    rng=np.random.default_rng(seed)
    h,w=spr.shape[:2]; size=max(h,w)
    a=spr[...,3].astype(np.float32)/255
    solid=cv2.copyMakeBorder((a>.5).astype(np.uint8),1,1,1,1,cv2.BORDER_CONSTANT)
    d=cv2.distanceTransform(solid,cv2.DIST_L2,5)[1:-1,1:-1]
    nz=cv2.resize(rng.random((h//14+2,w//14+2)).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC)
    nz2=cv2.resize(rng.random((h//5+2,w//5+2)).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC)
    hsv=cv2.cvtColor(spr[...,:3],cv2.COLOR_BGR2HSV)
    green=((hsv[...,0]>=22)&(hsv[...,0]<=70)&(hsv[...,1]>70)).astype(np.float32)
    green=cv2.GaussianBlur(green,(0,0),2.5)
    ramp=np.clip((d/(size*band))+(nz-.5)*1.1+(nz2-.5)*.5-.15,0,1)
    a*=1-green*(1-ramp)*.95
    a*=np.clip(d/(size*feather)+(nz2-.5)*1.4,0,1)
    out=spr.copy(); out[...,3]=(a*255).astype(np.uint8)
    return out
BUILD=('domy-male','domy-srednie','domy-L-i-T','domy-nietypowe','szopy-i-przybudowki','karczmy','rzemioslo','gospodarcze','domy-z-podworkiem','cale-gospodarstwa','domy-i-stodoly-farm','zagrody','stragany','studnie-i-ozdoby','swiatynie-i-urzedy')
GREEN=('deby','liscaste','iglaste','owocowe-i-kwitnace','mlode-drzewka','kepy','laski','skraj-lasu','krzewy','trawy-i-kwiaty')
def shade(bgr,what):
    hsv=cv2.cvtColor(bgr,cv2.COLOR_BGR2HSV).astype(np.float32); h,sa,v=hsv[...,0],hsv[...,1],hsv[...,2]
    soft=lambda m:cv2.GaussianBlur(m.astype(np.float32),(0,0),1)
    slate=soft((h>=85)&(h<=135)&(sa>22)); red=soft(((h<=12)|(h>=170))&(sa>110)); green=soft((h>=(19 if STYLE=='westfall' else 25))&(h<=95)&(sa>(35 if STYLE!='elwynn' else 50)))
    if STYLE=='westfall':
        roof=np.maximum(slate,red) if what=='build' else 0*h
        nh=h*(1-roof)+21*roof; sa=sa*(1-roof)+np.clip(sa*1.3+55,0,190)*roof; v=v*(1-roof)+np.clip(v*1.22+12,0,245)*roof
        nh=nh*(1-green)+(21+(np.clip(nh,25,80)-25)*.08)*green; sa=sa*(1-green)+np.clip(sa*1.05+18,0,215)*green; v=v*(1-green)+np.clip(v*1.22+14,0,240)*green
    else:
        nh=h.copy()
        if what=='build':
            roof=np.maximum(slate,red)
            nh=nh*(1-roof)+128*roof; sa=sa*(1-.35*roof); v=v*(1-.36*roof)
            sa=sa*.8; v=v*.86
        nh=nh*(1-green)+(nh*.4+88*.6)*green; sa=sa*(1-.62*green); v=v*(1-.24*green)
    out=np.dstack([np.clip(nh,0,179),np.clip(sa,0,255),np.clip(v,0,255)]).astype(np.uint8)
    return cv2.cvtColor(out,cv2.COLOR_HSV2BGR)
class Map:
    def __init__(s):
        s.img=None
        s.canopy=np.zeros((OH,OW),np.uint8); s.block=np.zeros((H,W),np.uint8); s.occ=np.zeros((H,W),np.uint8); s.build=np.zeros((H,W),np.uint8)
        s.cache={}
        # Pictures whose whole shape sways (trees, bushes), and pictures with water painted in them.
        s.sway,s.wet={},{}
        s.ripple=np.zeros((OH,OW),np.uint8)
    def sprite(s,spr,size,angle=0,flip=False,tone=1.0):
        "scaled (longest side = size base px), rotated copy"
        h,w=spr.shape[:2]; f=size*K/max(h,w)
        a=spr[...,3:].astype(np.float32)/255
        pm=np.dstack([spr[...,:3]*a,a*255]).astype(np.float32)
        pm=cv2.resize(pm,(max(1,int(w*f)),max(1,int(h*f))),interpolation=cv2.INTER_AREA if f<1 else cv2.INTER_CUBIC)
        if flip: pm=pm[:,::-1]
        if angle:
            h,w=pm.shape[:2]; M=cv2.getRotationMatrix2D((w/2,h/2),angle,1)
            c,sn=abs(M[0,0]),abs(M[0,1]); nw,nh=int(w*c+h*sn)+2,int(w*sn+h*c)+2
            M[0,2]+=nw/2-w/2; M[1,2]+=nh/2-h/2
            pm=cv2.warpAffine(pm,M,(nw,nh),flags=cv2.INTER_LINEAR)
        al=np.clip(pm[...,3]/255,0,1)
        rgb=np.clip(pm[...,:3]/np.maximum(al,1e-3)[...,None]*tone,0,255)
        return rgb,al
    def stamp(s,spr,cx,cy,size,angle=0,flip=False,tone=1.0,shadow=.4,lift=3,canopy=False,block=False,alpha=1.0):
        rgb,al=s.sprite(spr,size,angle,flip,tone); al=al*alpha
        h,w=al.shape; x,y=int(cx*K-w/2),int(cy*K-h/2)
        def clip(x,y,w,h):
            x0,y0,x1,y1=max(x,0),max(y,0),min(x+w,OW),min(y+h,OH)
            if x0>=x1 or y0>=y1: return None,None
            return (slice(y0,y1),slice(x0,x1)),(slice(y0-y,y1-y),slice(x0-x,x1-x))
        if shadow:
            d=int(lift*K); p=max(3,d)
            sm=cv2.copyMakeBorder(al,p,p,p,p,cv2.BORDER_CONSTANT)
            small=cv2.resize(sm,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA)
            small=cv2.GaussianBlur(small,(0,0),max(.7,d/7))
            sm=cv2.resize(small,(sm.shape[1],sm.shape[0]))
            R,r=clip(x+d-p,y+d-p,sm.shape[1],sm.shape[0])
            if R: s.img[R]=(s.img[R]*(1-shadow*sm[r][...,None]*np.array([1.0,.95,1.0],np.float32))).astype(np.uint8)
        R,r=clip(x,y,w,h)
        if not R: return
        a=al[r][...,None]
        s.img[R]=(s.img[R]*(1-a)+rgb[r]*a).astype(np.uint8)
        canopy = canopy or id(spr) in s.sway
        water = s.water_of(spr,rgb) if id(spr) in s.wet else None
        if water is None: s.ripple[R]=(s.ripple[R]*(1-al[r])).astype(np.uint8)
        else: s.ripple[R]=(s.ripple[R]*(1-al[r])+water[r]*al[r]).astype(np.uint8)
        if canopy: s.canopy[R]=np.maximum(s.canopy[R],(al[r]*255).astype(np.uint8))
        else: s.canopy[R]=(s.canopy[R]*(1-al[r])).astype(np.uint8)
        if block:
            m=cv2.resize((al>.6).astype(np.uint8),(max(1,w//K),max(1,h//K)),interpolation=cv2.INTER_NEAREST)
            s.mark(s.block,m,cx,cy)
    def water_of(s,spr,rgb):
        """Where a stamped picture shows open water (strong teal or blue, not grey-blue slate)."""
        hsv=cv2.cvtColor(rgb.astype(np.uint8),cv2.COLOR_BGR2HSV)
        m=cv2.inRange(hsv,(78,105,30),(112,255,235))
        m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,ell(9))
        n,lab,stats,_=cv2.connectedComponentsWithStats(m)
        for i in range(1,n):
            if stats[i,cv2.CC_STAT_AREA]<260*K: m[lab==i]=0
        return m
    def footprint(s,spr,size,angle=0,flip=False,grow=2):
        h,w=spr.shape[:2]; f=size/max(h,w)
        m=cv2.resize(spr[...,3],(max(1,int(w*f)),max(1,int(h*f))),interpolation=cv2.INTER_AREA)
        if flip: m=m[:,::-1]
        m=cv2.copyMakeBorder(m,size//2+grow,size//2+grow,size//2+grow,size//2+grow,cv2.BORDER_CONSTANT)
        if angle:
            M=cv2.getRotationMatrix2D((m.shape[1]/2,m.shape[0]/2),angle,1); m=cv2.warpAffine(m,M,m.shape[::-1])
        m=(m>100).astype(np.uint8)
        if grow: m=cv2.dilate(m,ell(grow*2+1))
        ys,xs=np.nonzero(m); cy,cx=m.shape[0]//2,m.shape[1]//2
        return ys-cy,xs-cx
    def free(s,fp,cx,cy,tol=.02,margin=4):
        ys=fp[0]+int(cy); xs=fp[1]+int(cx)
        if len(ys)==0 or ys.min()<-margin or xs.min()<-margin or ys.max()>=H+margin or xs.max()>=W+margin: return False
        ys=np.clip(ys,0,H-1); xs=np.clip(xs,0,W-1)
        return s.occ[ys,xs].mean()<=tol
    def take(s,fp,cx,cy,val=1):
        s.occ[np.clip(fp[0]+int(cy),0,H-1),np.clip(fp[1]+int(cx),0,W-1)]=val
    def mark(s,grid,m,cx,cy):
        h,w=m.shape; x,y=int(cx-w/2),int(cy-h/2)
        x0,y0,x1,y1=max(x,0),max(y,0),min(x+w,W),min(y+h,H)
        if x0<x1 and y0<y1: grid[y0:y1,x0:x1]|=m[y0-y:y1-y,x0-x:x1-x]

def road_line(rng,a,b,amp,wig=1.0):
    a,b=np.array(a,float),np.array(b,float); L=np.linalg.norm(b-a); n=int(L)+2
    t=np.linspace(0,1,n); d=(b-a)/max(L,1); nr=np.array([-d[1],d[0]])
    off=sum(rng.uniform(-1,1)*amp/k*np.sin(np.pi*t*k) for k in (1,2,4,7))
    off+=wig*rng.uniform(1.5,3)*np.sin(t*L/19+rng.random()*6)*np.sin(np.pi*t)
    return a+(b-a)*t[:,None]+nr*off[:,None]

def line_mask(lines,width,w=W,h=H,k=1):
    m=np.zeros((h,w),np.uint8)
    for l in lines: cv2.polylines(m,[np.round(l*k*16).astype(np.int32)],False,255,max(1,int(width*k)),cv2.LINE_AA,4)
    return m

