# python grips.py bones.json grips.json      (pip install numpy scipy;  bones.json: rest pose of the hand bones, metres)
# Finds the hand on the racket: finger tips on the places seen in the photographs, joints inside human limits, nothing inside the wood.
import json,sys,numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
B=json.load(open(sys.argv[1]))['R'];O=np.array(B['hand']);f,k,p=(np.array(B[x]) for x in 'fkp');k=k-f*(k@f);k/=np.linalg.norm(k);p=np.cross(f,k);FN=['thumb','index','middle','ring','little']
HF=np.array([f,k,p])                       # rest hand frame: rows
P={n:(np.array(B['F'][n]['pos'])-O)@HF.T for n in FN};TIP={n:B['F'][n]['tip'] for n in FN}   # in (f,k,p) coordinates
# right-handed: fingers, thumb side, BACK of the hand (palm = -z)
det=np.linalg.det(HF)
AX=np.array([0,1.,0])
def chk():
    v=Ro.from_rotvec(AX*.3).apply([1,0,0]);return v[2]<0
if not chk():AX=-AX
def chain(n,rots):
    q=P[n];R=Ro.identity();pos=[q[0]];Rs=[]
    for j in range(3):
        R=R*rots[j];Rs.append(R);nx=(q[j+1]-q[j]) if j<2 else (q[2]-q[1])/np.linalg.norm(q[2]-q[1])*TIP[n];pos.append(pos[-1]+R.apply(nx))
    return np.array(pos),Rs
def fingers(x):
    out={}
    for i,n in enumerate(FN[1:]):
        m,a,pi=x[i*3:i*3+3];di=(P[n][1]-P[n][0]);out[n]=chain(n,[Ro.from_rotvec(np.array([0,0,1.])*a)*Ro.from_rotvec(AX*m),Ro.from_rotvec(AX*pi),Ro.from_rotvec(AX*pi*.6)])
    t=x[12:17];ax2=np.cross(P['thumb'][2]-P['thumb'][1],[0.3,0.2,1]);ax2/=np.linalg.norm(ax2)
    out['thumb']=chain('thumb',[Ro.from_rotvec(t[:3]),Ro.from_rotvec(ax2*t[3]),Ro.from_rotvec(ax2*t[4])]);return out
cy,ry,rx=.155,.081,.0755
def inside(q,r):                          # how deep a ball of radius r at q (racket coordinates) is in the racket
    X,Y,Z=q;b=0;e=np.hypot(X/rx,(Y-cy)/ry)
    if e<1.02 and Y>.076:b=max(0,.0066+r-abs(Z))
    if -.03<Y<.09:
        d=np.hypot(X/.0145,Z/.0112);h=max(0,1-d)*.012;g=np.hypot(X,Z);s=(.0145*.0112)/max(1e-6,np.hypot(.0112*X/max(g,1e-6),.0145*Z/max(g,1e-6)));b=max(b,max(0,s+r-g))
    return b
G={
 'shake':dict(tip=dict(thumb=(-.026,.100,.0066+.0085),index=(-.036,.094,-.0066-.0065),middle=(.004,.058,.0185),ring=(.008,.036,.0190),little=(.006,.014,.0190)),
   f=(-.70,.70,-.05),p=(-.1,0,1.),seed_o=(.075,.0,-.02)),
 'pen':dict(tip=dict(thumb=(-.022,.098,.0066+.0085),index=(.021,.094,.0066+.0065),middle=(.004,.116,-.0066-.0065),ring=(-.010,.112,-.0066-.0085),little=(-.022,.104,-.0066-.011)),
   f=(.42,.72,.55),p=(-.85,.35,.1),seed_o=(-.05,-.03,-.06)),
}
def base(T):
    f0=np.array(T['f'],float);f0/=np.linalg.norm(f0);p0=np.array(T['p'],float);p0-=f0*(p0@f0);p0/=np.linalg.norm(p0);b0=-p0;return np.stack([f0,np.cross(b0,f0),b0],1)
def solve(g,seed):
    T=G[g];rng=np.random.RandomState(seed);M=base(T)
    R0=Ro.from_matrix(M);lim=np.array([[-.25,1.45],[-.22,.22],[.05,1.7]]*4+[[-.9,.9]]*3+[[-.15,.95],[-.2,1.1]])
    want=0.35 if g=='pen' else 1.1
    def un(x):R=Ro.from_rotvec(x[:3])*R0;return R,x[3:6]*.1,x[6:]
    def res(x,full=False):
        R,o,a=un(x);F=fingers(a);r=[]
        for n in FN:
            q=R.apply(F[n][0])+o;r+=list((q[3]-np.array(T['tip'][n]))*(260 if n in('thumb','index','middle') else 160))
            for j,w in ((1,.0075),(2,.0070)):
                m=q[j];r.append(inside(m,w)*320);r.append(inside((q[j]+q[j+1])/2,w-.0005)*320)
            r.append(inside((q[0]+q[1])/2,.009)*320); r.append(inside(q[3],.004)*200)
        q=R.apply(np.array([[.045,.0,0],[.075,0,.0],[.02,0,0],[.06,.025,0],[.06,-.025,0]]))+o
        r+=[inside(v,.013)*320 for v in q]
        # the web between thumb and index lies on the handle
        web=R.apply((F['thumb'][0][1]+F['index'][0][0])/2)+o;Y=.028 if g=='pen' else .062;gap=np.hypot(web[0],web[2])-(.026 if g=='pen' else .024);r+=[gap*(130 if g=='pen' else 90),(web[1]-Y)*30]
        lo,hi=lim[:,0],lim[:,1];r+=list((np.maximum(0,lo-a)+np.maximum(0,a-hi))*14);r+=list(a[1:12:3]*1.2);r+=list(x[:3]*want*3);r+=[a[i*3]*.15 for i in range(4)];r+=[(a[3*i]-a[3*i+3])*.5 for i in (1,2)]+[(a[3*i+2]-a[3*i+5])*.5 for i in (1,2)]
        r+=list(a[12:15]*.8)
        return np.array(r)
    x0=np.r_[rng.normal(0,.35,3)*(seed>0),np.array(T['seed_o'])*10+rng.normal(0,.2,3)*(seed>0),np.tile([.7,0,.9],4),np.zeros(3),.3,.3]
    s=least_squares(res,x0,method='trf',max_nfev=160);return s.cost,s.x,un,res
out={}
from concurrent.futures import ProcessPoolExecutor
def job(a):
    c,x,_,_=solve(*a);return c,a[0],x
if __name__=='__main__':
    with ProcessPoolExecutor(3) as ex:R=list(ex.map(job,[(g,s) for g in G for s in range(9)]))
    for g in G:
        c,_,x=min([r for r in R if r[1]==g],key=lambda r:r[0]);T=G[g]
        M=base(T)
        Rr=Ro.from_rotvec(x[:3])*Ro.from_matrix(M);o=x[3:6]*.1;a=x[6:];F=fingers(a);H=None
        print(g,'cost',round(c,2),'f',np.round(Rr.apply([1,0,0]),2),'k',np.round(Rr.apply([0,1,0]),2),'palm',np.round(Rr.apply([0,0,-1]),2),'wrist',np.round(o,3))
        for n in FN:q=Rr.apply(F[n][0][3])+o;print('  ',n,'tip err mm',round(1000*np.linalg.norm(q-T['tip'][n]),1),'angles',np.round(np.degrees(a[12:17] if n=='thumb' else a[(FN.index(n)-1)*3:(FN.index(n)-1)*3+3])).astype(int))
        # to rest world axes: v_world = HF.T v_hand
        W=lambda R:(HF.T@R.as_matrix()@HF)
        rq=Ro.from_matrix(HF.T@Rr.inv().as_matrix())                 # racket axes in rest world coordinates (hand unrotated)
        rp=HF.T@Rr.inv().apply(-o)
        out[g]=dict(q=[round(v,5) for v in rq.as_quat()],p=[round(v,5) for v in rp],fingers={n:[[round(v,5) for v in Ro.from_matrix(W(R)).as_quat()] for R in F[n][1]] for n in FN})
    print('det',det);json.dump(out,open(sys.argv[2],'w'))
