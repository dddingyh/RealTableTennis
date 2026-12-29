"""Finds the camera of a photograph from the table in it (2.74 x 1.525 x 0.76 m, net 0.1525 m) and measures what stands on the floor.
   python measure.py [out.npy]        (pip install numpy scipy)      picture: "Matchs de 32e de finale ... 12.jpg", 1280 px wide, see assets/CREDITS.md"""
import sys
import numpy as np
from scipy.optimize import least_squares
def rot(r):
    t=np.linalg.norm(r)+1e-12;k=r/t;K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
# world: X along the table (left->right in the photo), Y away from the camera, Z up, origin on the floor under the net
L,W,H=1.37,.7625,.76
P=[((-L,-W,H),(336,331.5)),((L,-W,H),(986,331.5)),((L,W,H),(918.5,259)),((-L,W,H),(305,259)),((0,-.915,H+.1525),(671.5,301.5)),((0,.915,H+.1525),(606,218.5)),((0,-W,H),(665,331.5)),((0,W,H),(604,259))]
X=np.array([p[0] for p in P],float);U=np.array([p[1] for p in P],float)
def look(p):   # p: cam pos(3), yaw, pitch, roll, f, cx, cy
    c=p[:3];y,pi,r=p[3:6];F=np.array([np.sin(y)*np.cos(pi),np.cos(y)*np.cos(pi),np.sin(pi)]);R=np.cross(F,[0,0,1]);R/=np.linalg.norm(R);D=np.cross(F,R);c1,s1=np.cos(r),np.sin(r);return c,np.array([c1*R+s1*D,-s1*R+c1*D,F])
def proj(p,X):
    c,M=look(p);q=(X-c)@M.T;return q[:,:2]/q[:,2:]*p[6]*1000+p[7:9]*100
def res(p):return np.r_[(proj(p,X)-U).ravel(),(p[7]-6.4)*.8,(p[8]-3.15)*.8]
best=None
for d in (15,20,25,32):
  for h in (4,7,10):
    for x in (-3,0,3):
      p0=np.array([x,-d,h,np.arctan2(-x,d),-np.arctan2(h-1,d),0,d*.237,6.4,3.15]);r=least_squares(res,p0,x_scale=[1,5,1,.05,.05,.02,1,1,1])
      if best is None or r.cost<best.cost:best=r
p=best.x;
if len(sys.argv) > 1: np.save(sys.argv[1], p)
print('camera', np.round(p[:3], 2), 'error px', round(float(np.sqrt(np.mean((proj(p, X) - U) ** 2))), 2))
def on(u, v, axis, val): c, M = look(p); d = np.array([(u - p[7] * 100) / p[6] / 1000, (v - p[8] * 100) / p[6] / 1000, 1]) @ M; return c + d * (val - c[axis]) / d[axis]
foot = on(30, 272, 2, 0); print('fence: distance', round(foot[1], 2), 'height', round(on(30, 118, 1, foot[1])[2], 2)); print('foot of the table', np.round(on(430, 496, 2, 0)[:2], 2))
