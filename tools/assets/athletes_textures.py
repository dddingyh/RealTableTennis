import numpy as np
from PIL import Image, ImageDraw, ImageFilter
P='./sources/microsoft/microsoft-rocketbox/Assets/Avatars/Professions/'
def load(a,b,k): return Image.open(f'{P}{a}/Textures/{b}_{k}.tga')
def shade(nm):
    n=np.asarray(nm.convert('RGB')).astype(float)/127.5-1; s=n[...,0]*0.10+n[...,1]*0.42+n[...,2]*0.9; return np.clip(0.42+0.62*s,0.55,1.12)[...,None]
def jersey(a,b,base,dark,trim,acc,num):
    im=load(a,b,'body_color').convert('RGB'); S=im.size[0]; k=S/600; A=np.asarray(im).astype(float); sh=shade(load(a,b,'body_normal').resize(im.size))
    mask=np.zeros((S,S),bool); mask[int(6*k):int((506 if b=="m301" else 549)*k),int(196*k):int(409*k)]=1; mask[int(178*k):int(374*k),int(157*k):int(447*k)]=1
    lum=A.sum(2); neck=(lum<16)&mask                                # padding and neck hole stay
    d=Image.new('RGB',(S,S),base); x=ImageDraw.Draw(d); q=lambda *p:[(u*k,v*k) for u,v in p]
    x.polygon(q((195,0),(225,0),(225,600),(195,600)),fill=dark); x.polygon(q((380,0),(410,0),(410,600),(380,600)),fill=dark)                                   # side panels
    for i in range(5): x.polygon(q((225,520-i*17),(380,428-i*17),(380,437-i*17),(225,529-i*17)),fill=acc if i%2==0 else dark)                              # rising stripes, front
    for i in range(4): x.polygon(q((225,60+i*16),(380,118+i*16),(380,126+i*16),(225,68+i*16)),fill=dark)
    x.polygon(q((157,178),(212,178),(212,374),(157,374)),fill=dark); x.polygon(q((395,178),(447,178),(447,374),(395,374)),fill=dark)
    d=d.filter(ImageFilter.GaussianBlur(0.8)); x=ImageDraw.Draw(d); x.ellipse([336*k,333*k,350*k,349*k],fill=trim); x.polygon(q((333,350),(337,343),(342,347),(337,354)),fill=trim)           # small racket badge
    D=np.asarray(d).astype(float); or_=(A[...,0]>120)&(A[...,1]<A[...,0]*0.5)&(A[...,2]<A[...,0]*0.35)
    badge=np.zeros((S,S),bool); badge[int(360*k):int(405*k),int(255*k):int(345*k)]=1; col=or_&mask&~badge; D[col]=trim
    out=A.copy(); m=mask&~neck; out[m]=(D*sh)[m]
    # shorts: solid, with the trim colour at the hem; printed numbers and maker's marks removed
    for x0,x1 in ((0,172),(428,600)):
        r=np.zeros((S,S),bool); r[0:int(116*k),int(x0*k):int(x1*k)]=1; r&=lum>10; out[r]=(np.array([24,26,32])*sh*1.25)[r]
        h=np.zeros((S,S),bool); h[int(112*k):int(126*k),int(x0*k):int(x1*k)]=1; out[h&or_]=trim
    return Image.fromarray(np.clip(out,0,255).astype('uint8'))
def tint(a,b,col,box):
    im=load(a,b,'body_color').convert('RGB'); A=np.asarray(im).astype(float); S=A.shape[0]; k=S/600; m=np.zeros((S,S),bool); x0,y0,x1,y1=box; m[int(y0*k):int(y1*k),int(x0*k):int(x1*k)]=1; sat=A.max(2)-A.min(2); m&=(sat<26)&(A.sum(2)>90); L=A.mean(2,keepdims=True)/190; A[m]=(np.array(col)*L)[m]; return Image.fromarray(np.clip(A,0,255).astype('uint8'))
jobs={'looper':('Sports_Male_02','m301',lambda a,b:jersey(a,b,(186,22,30),(92,10,20),(245,240,230),(240,190,60),1)),'tricky':('Sports_Male_03','m300',lambda a,b:jersey(a,b,(70,38,140),(34,20,78),(70,225,205),(70,225,205),1)),'speed':('Sports_Male_04','m026',lambda a,b:load(a,b,'body_color').convert('RGB')),'chopper':('Sports_Female_02','f013',lambda a,b:tint(a,b,(26,112,82),(180,0,420,490)))}
for n,(a,b,f) in jobs.items():
    f(a,b).save(f'tex/{n}_body.webp',quality=86); load(a,b,'head_color').convert('RGB').resize((1024,1024),Image.LANCZOS).save(f'tex/{n}_head.webp',quality=88)
    for p,s in (('body',1024),('head',1024)):
        load(a,b,p+'_normal').convert('RGB').resize((s,s),Image.LANCZOS).save(f'tex/{n}_{p}_n.webp',quality=88)
        sp=np.asarray(load(a,b,p+'_specular').convert('L').resize((512,512),Image.LANCZOS)).astype(float)/255; r=np.clip(0.86-sp*1.0,0.36,0.95)*255; Image.fromarray(np.stack([np.full_like(r,255),r,np.zeros_like(r)],2).astype('uint8')).save(f'tex/{n}_{p}_r.webp',quality=86)
    try: load(a,b,'opacity_color').convert('RGBA').resize((1024,1024),Image.LANCZOS).save(f'tex/{n}_opacity.webp',quality=86)
    except FileNotFoundError: pass
Image.open('tex/looper_body.webp').resize((700,700)).save('j.png')
