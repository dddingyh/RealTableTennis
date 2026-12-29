"""Strokes of real match players for the opponent.   python strokes.py <work dir> fetch|cut|clips        (pip install remotezip numpy scipy)
Source: LATTE-MV (Etaat, Kalaria, Rahmanian, Sastry; UC Berkeley, 2025), 3D poses reconstructed from recordings of professional matches, Apache-2.0, https://huggingface.co/datasets/ember-lab-berkeley/LATTE-MV
fetch: only the pose files of up to three rallies per match, out of the 16.8 GB archive;  cut: every stroke in the player's own frame, sorted by kind;  clips: the typical one of each kind -> src/view/art/clips.js"""
import sys,os
D=os.path.join(os.path.abspath(sys.argv[1]),'');os.makedirs(D+'recon',exist_ok=True);STEP=sys.argv[2]
if STEP=='fetch':
    import json,random,os,threading,time
    from remotezip import RemoteZip
    from concurrent.futures import ThreadPoolExecutor
    U='https://huggingface.co/datasets/ember-lab-berkeley/LATTE-MV/resolve/main/release_data.zip'

    if not os.path.exists(D+'names.json'):
        with RemoteZip(U) as z: json.dump([(i.filename,i.file_size,i.compress_size) for i in z.infolist()],open(D+'names.json','w'))
    R=[n for n in json.load(open(D+'names.json')) if n[0].endswith('_recon.npy') and n[1]>250000 and '__MACOSX' not in n[0]];random.seed(2);by={}
    for n in R:by.setdefault(n[0].split('/')[1],[]).append(n)
    pick=[n for v in by.values() for n in random.sample(v,min(3,len(v)))];random.shuffle(pick);print(len(pick),flush=True);os.makedirs(D+'recon',exist_ok=True);T0=time.time()
    def work(ch):
        z=RemoteZip(U);k=0
        for n in ch:
            o=D+'recon/'+n[0].split('/')[-1]
            if os.path.exists(o):continue
            if time.time()-T0>900:break
            try:open(o,'wb').write(z.read(n[0]));k+=1
            except Exception as e:time.sleep(8)
        return k
    with ThreadPoolExecutor(4) as ex:print(sum(ex.map(work,[pick[i::4] for i in range(4)])),'files',round(time.time()-T0),'s of',len(pick))
if STEP=='cut':
    # strokes of real match players: aligned at the contact, in the player's own frame [racket side, up, forward], metres
    import numpy as np,glob
    from scipy.signal import savgol_filter
    J=dict(nose=0,neck=1,sR=2,eR=3,wR=4,sL=5,eL=6,wL=7,pel=8,hR=9,kR=10,aR=11,hL=12,kL=13,aL=14,tL=19,tR=22,heL=21,heR=24,top=38,thorax=40,spine=41,head=43)
    TS=np.arange(-36,43)/60.;out=[];meta=[]
    for fi,f in enumerate(sorted(glob.glob(D+'recon/*.npy'))):
        try:a=np.load(f,allow_pickle=True).astype(float)
        except Exception:continue
        fps=a[0,0,0];n=int(a[0,0,2]);a=a[:n]
        if not 24<fps<62 or n<60:continue
        hand=[4,4]
        for pl in(0,1):                                   # the racket hand is the one that is fast at the contacts
            P=a[:,2+44*pl:46+44*pl];hh=np.where(a[:,1,pl]>0)[0];hh=hh[(hh>4)&(hh<n-5)]
            if len(hh):
                g=lambda j:np.median([np.linalg.norm(P[h+3,j]-P[h,j]-(P[h+3,8]-P[h,8]))+np.linalg.norm(P[h,j]-P[h-3,j]-(P[h,8]-P[h-3,8])) for h in hh])
                hand[pl]=7 if g(7)>1.3*g(4) else 4 if g(4)>1.15*g(7) else 0
        for pl in(0,1):
            P=a[:,2+44*pl:46+44*pl];hits=np.where(a[:,1,pl]>0)[0]
            if hand[pl]==0 or len(hits)<1 or not np.isfinite(P).all():continue
            bone=lambda i,j:np.median(np.linalg.norm(P[:,i]-P[:,j],axis=1))
            s=(1.78*.245)/((bone(10,11)+bone(13,14))/2)  if False else 1.78/ (bone(11,10)+bone(10,9)+np.median(np.linalg.norm(P[:,8]-P[:,1],axis=1))+np.median(np.linalg.norm(P[:,1]-P[:,38],axis=1))+.08*1/ .0038*0+30)
            Q=P*s;w=max(5,int(fps*.17)|1);Q=savgol_filter(Q,w,3,axis=0)
            fwd=-np.sign(np.median(P[:,8,0]));right=-fwd if False else fwd           # x is along the table; y?
            lh=hand[pl]==7
            for h in hits:
                t=h/fps
                idx=(t+TS)*fps
                if idx[0]<0 or idx[-1]>n-1:continue
                i0=np.floor(idx).astype(int);u=(idx-i0)[:,None,None];X=Q[i0]*(1-u)+Q[np.minimum(i0+1,n-1)]*u
                out.append(X);meta.append((fi,pl,h,fps,fwd,lh,s))
    X=np.array(out);M=np.array(meta,float);print(X.shape,'left handed',M[:,5].mean())
    # handedness of the coordinate system: find lateral sign from the hips of players looking forward (right hip minus left hip)
    v=X[:,36,9]-X[:,36,12];print('R-L hip y * fwd median',np.median(v[:,1]*M[:,4]));sg=np.sign(np.median(v[:,1]*M[:,4]))
    F=M[:,4][:,None,None];lat=X[...,1]*F*sg;fw=X[...,0]*F;up=X[...,2];c=36
    Y=np.stack([lat,up,fw],-1)
    floor=np.minimum(np.median(Y[:,:,[11,24]].min(2)[...,1],1),np.median(Y[:,:,[14,21]].min(2)[...,1],1));Y[...,1]-=floor[:,None,None]
    lh=M[:,5]>0;m=Y[lh].copy();m[...,0]*=-1;sw=list(range(44))
    for i,j in((2,5),(3,6),(4,7),(9,12),(10,13),(11,14),(15,16),(17,18),(19,22),(20,23),(21,24),(25,30),(26,29),(27,28),(31,36),(32,35),(33,34)):sw[i],sw[j]=j,i
    Y[lh]=m[:,:,sw]
    o=Y[:,c,8].copy();o[:,1]=0;Y-=o[:,None,None]
    np.savez_compressed(D+'strokes.npz',Y=Y.astype(np.float32),M=M,TS=TS)
    wr=Y[:,:,4];vel=np.gradient(wr,1/60.,axis=1);sp=np.linalg.norm(vel,axis=-1);pk=sp[:,24:49].argmax(1)-12
    print('height head',np.median(Y[:,c,38,1]),'peak speed',np.percentile(sp.max(1),[10,50,90]).round(1),'peak offset frames',np.percentile(pk,[10,50,90]));print('wrist lat at contact',np.percentile(wr[:,c,0],[5,25,50,75,95]).round(2),'up',np.percentile(wr[:,c,1],[5,50,95]).round(2),'fwd',np.percentile(wr[:,c,2],[5,50,95]).round(2))
    import numpy as np
    z=np.load(D+'strokes.npz');Y=z['Y'];c=36
    wr=Y[:,:,4];v=np.gradient(wr,1/60.,axis=1);sh=(Y[:,:,2]+Y[:,:,5])/2
    # true contact: the moment of greatest speed close to the label
    sp=np.linalg.norm(v,axis=-1)
    bone=np.stack([np.linalg.norm(Y[:,:,i]-Y[:,:,j],axis=-1) for i,j in((2,3),(3,4),(9,10),(10,11),(12,13),(13,14))],-1);jit=(bone.std(1)/bone.mean(1)).max(1);acc=np.linalg.norm(np.diff(Y[:,:,8],n=2,axis=1),axis=-1).max(1)
    good=(jit<.26)&(acc<.05)&(Y[:,c,38,1]>1.05)&(Y[:,c,38,1]<1.9)
    lat=wr[:,c,0]-sh[:,c,0];dl=wr[:,c+10,0]-wr[:,c-10,0];du=wr[:,c+10,1]-wr[:,c-10,1];df=wr[:,c+10,2]-wr[:,c-10,2];spc=sp[:,c-4:c+5].max(1)
    fh=(dl<-.10)&(lat>.12);bh=(dl>.06)&(lat<.42)
    print('all',len(Y),'good',good.sum(),'fh',(fh&good).sum(),'bh',(bh&good).sum())
    K={}
    K['fh_loop']=good&fh&(du>.42)&(spc>5);K['fh_drive']=good&fh&(du>.10)&(du<.42)&(spc>4);K['fh_smash']=good&fh&(wr[:,c,1]>1.28)&(du<.15)&(spc>5)
    K['bh_loop']=good&bh&(du>.22)&(spc>3.5);K['bh_drive']=good&bh&(abs(du)<.22)&(df>.10)&(spc>2.2)
    K['bh_push']=good&(lat<.30)&(du<.02)&(df>.05)&(spc<3.2)&(abs(dl)<.30);K['fh_push']=good&(lat>.22)&(du<.08)&(df>.08)&(spc<3.4)&(abs(dl)<.35)
    K['bh_chop']=good&(lat<.25)&(du<-.28)&(spc>2.5);K['fh_chop']=good&(lat>.2)&(du<-.28)&(spc>2.5)
    # where the ball is met must fit the place the game lets a player stand
    lp,fp=wr[:,c,0]-Y[:,c,8,0],wr[:,c+(0),2]
    for k in K:K[k]&=((lp>.22)&(lp<.80)&(fp>-.12)&(fp<.75)) if k[0]=='f' else ((lp>-.25)&(lp<.42)&(fp>.08)&(fp<.85))
    for k,m in K.items():print(k,m.sum(),'med speed',np.median(spc[m]).round(1) if m.any() else '')
    np.savez(D+'cls.npz',**K)
if STEP=='clips':
    import numpy as np
    from scipy.signal import savgol_filter
    z=np.load(D+'strokes.npz');Y=z['Y'].astype(float);K=np.load(D+'cls.npz');c=36
    use=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,19,22,38];wt=np.ones(44)*.0
    for j in use:wt[j]=1
    for j in(3,4):wt[j]=3
    bones=[(8,1),(1,38),(1,2),(2,3),(3,4),(1,5),(5,6),(6,7),(8,9),(9,10),(10,11),(11,22),(8,12),(12,13),(13,14),(14,19)]
    # segment lengths of a 1.80 m player
    Ln={(8,1):.52,(1,38):.29,(1,2):.18,(1,5):.18,(2,3):.30,(5,6):.30,(3,4):.265,(6,7):.265,(8,9):.10,(8,12):.10,(9,10):.44,(12,13):.44,(10,11):.42,(13,14):.42,(11,22):.17,(14,19):.17}
    def norm(P):                               # give every frame true segment lengths, starting at the pelvis
        Q=P.copy()
        for i,j in bones:
            d=P[...,j,:]-P[...,i,:];d/=np.linalg.norm(d,axis=-1,keepdims=True)+1e-9;Q[...,j,:]=Q[...,i,:]+d*Ln[(i,j)]
        fl=np.minimum(Q[...,11,1],Q[...,14,1]);return Q,fl
    def build(m,k=None,lo=12,hi=62):
        A=Y[m];n=len(A)
        F=(A*np.sqrt(wt)[None,None,:,None])[:,lo:hi][:, :, use].reshape(n,-1)
        d=((F[:,None]-F[None])**2).sum(-1)**.5;med=np.argsort(np.sort(d,1)[:,1:max(4,n//4)].mean(1))[0]
        k=k or max(6,min(28,n//3));near=np.argsort(d[med])[:k];ref=A[med];S=[]
        for i in near:
            b=None
            for s in range(-5,6):
                q=np.roll(A[i],s,0);e=(((q-ref)[lo:hi][:,use])**2*wt[use][None,:,None]).sum()
                if b is None or e<b[0]:b=(e,s)
            S.append(np.roll(A[i],b[1],0))
        T=np.mean(S,0);T=savgol_filter(T,9,3,axis=0);T,fl=norm(T);T[...,1]-=np.median(np.sort(fl)[:40])-.085;return T,n,k
    # the strokes as the game needs them: 17 joints, 30 frames a second, millimetres / 2, time 0 = contact
    import numpy as np,base64,json
    z={n:build(K[n])[0] for n in K.files if K[n].sum()>5};J=[8,1,38,2,3,4,5,6,7,9,10,11,22,12,13,14,19];o={};R=[]
    for k in z:
        T=z[k];sp=np.linalg.norm(np.gradient(T[:,4]-T[:,8],1/60.,axis=0),axis=1)
        c={'fh_loop':None}.get(k,0);w=np.arange(79)
        if k=='fh_loop':c=int(np.argmax(np.where((w>30)&(w<50)&(T[:,4,2]>-.05),1,0)))          # beside the body, on the way up
        elif k=='fh_smash':c=int(30+np.argmax(sp[30:46]))
        elif k in('bh_loop',):c=int(33+np.argmax(sp[33:46]))
        elif k.endswith('chop'):c=int(24+np.argmax(sp[24:42]))
        else:c=int(28+np.argmax(sp[28:38]))
        t=np.arange(-18,20)/30.;ix=c+t*60;ix=np.clip(ix,0,78);i0=np.floor(ix).astype(int);u=(ix-i0)[:,None,None];Q=T[i0]*(1-u)+T[np.minimum(i0+1,78)]*u;Q=Q[:,J].copy();tr=np.polyfit(t,Q[:,0][:,[0,2]],1)[0];Q[:,:,0]-=(tr[0]*t)[:,None];Q[:,:,2]-=(tr[1]*t)[:,None];org=Q[18,0].copy();org[1]=0;Q-=org
        o[k]=Q;R.append(Q[-1]);print(k,'contact frame',c,'wrist',Q[18,5].round(2),'speed',sp[c].round(1),'travel of the pelvis',(Q[:,0].max(0)-Q[:,0].min(0)).round(2))
    ready=np.mean([q-np.array([q[0,0],0,q[0,2]]) for q in R],0)
    # feet of the ready pose level, both sides even
    o={k:v for k,v in o.items()};enc=lambda a:base64.b64encode(np.round(a*2000).astype('<i2').tobytes()).decode()
    js="""// Strokes of real match players. Taken from LATTE-MV (Berkeley, Apache-2.0), 3D poses reconstructed from recordings of professional matches: 6041 strokes of 1994 rallies, aligned at the contact;
    // for every kind the most typical stroke, averaged with its nearest 10 to 28 neighbours (tools/motion/strokes.py). Joints in the player's frame [racket side, up, forward], half millimetres, 30 frames a second, 0 = contact at frame 18.
    export const JOINTS = ['pel', 'neck', 'top', 'sR', 'eR', 'wR', 'sL', 'eL', 'wL', 'hR', 'kR', 'aR', 'tR', 'hL', 'kL', 'aL', 'tL'];
    export const CLIPS = """+json.dumps({k:enc(v) for k,v in o.items()}|{'ready':enc(ready)},indent=1)+";\n"
    js=js.replace('\n    ','\n');open(''+os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../src/view/art/clips.js')+'','w').write(js);print(len(js)//1000,'kB')
