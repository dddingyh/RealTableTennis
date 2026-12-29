"""An athlete in match kit, from CC0 / CC-BY parts of the MakeHuman community (see assets/CREDITS.md): body, cloth folded by simulation, own kit designs painted in space.
   python athlete.py <name> <out dir> look|export        (pip install bpy numpy pillow; MPFB add-on 2.0.18 with the asset packs)"""
import bpy,sys,math,glob,os
import numpy as np
from mathutils import Vector
NAME,OUT,MODE=sys.argv[1:4];OUT=os.path.abspath(OUT);os.makedirs(OUT,exist_ok=True)
SPEC={
 'speed':dict(who='LIN',m=dict(gender=1.,age=.48,muscle=.74,weight=.40,proportions=.75,height=.55,race=dict(asian=1.,caucasian=0.,african=0.)),skin='young_asian_male',hair='short01',hairc='#17120f',brow='010',kit='fade'),
 'looper':dict(who='BRANDT',m=dict(gender=1.,age=.52,muscle=.86,weight=.50,proportions=.70,height=.60,race=dict(asian=.1,caucasian=.9,african=0.)),skin='young_caucasian_male2',hair='short04',hairc='#4a3324',tone='#d9a78a',brow='006',kit='blade'),
 'tricky':dict(who='SILVA',m=dict(gender=1.,age=.55,muscle=.66,weight=.40,proportions=.72,height=.66,race=dict(asian=.35,caucasian=.65,african=0.)),skin='toigo_light_skin_male_bronze',hair='short02',hairc='#3a2a1e',tone='#c08e6d',brow='001',kit='wave'),
 'chopper':dict(who='MORI',m=dict(gender=0.,age=.48,muscle=.66,weight=.42,proportions=.75,height=.60,cupsize=.38,firmness=.7,race=dict(asian=.9,caucasian=.1,african=0.)),skin='young_asian_female',hair='ponytail01',hairc='#1c1412',tone='#dcb096',brow='012',kit='petal')}[NAME]
m=dict(cupsize=.5,firmness=.5);m.update(SPEC['m'])
bpy.ops.wm.read_factory_settings(use_empty=True)
import addon_utils;addon_utils.enable('bl_ext.user_default.mpfb',default_set=True)
from bl_ext.user_default.mpfb.services import HumanService,LocationService
D=LocationService.get_user_data()+'/';sc=bpy.context.scene
b=HumanService.create_human(macro_detail_dict=m,scale=.1);b.name='body';one=lambda p:sorted(glob.glob(D+p))[0]
HumanService.set_character_skin(one(f"skins/{SPEC['skin']}/*.mhmat"),b,skin_type='GAMEENGINE')
rig=HumanService.add_builtin_rig(b,'game_engine');rig.name='rig'
P={}
def add(k,p,t):o=HumanService.add_mhclo_asset(one(p),b,asset_type=t,subdiv_levels=0,material_type='GAMEENGINE');o.name=k;P[k]=o;return o
add('eyes','eyes/high-poly/*.mhclo','Eyes');add('brow',f"eyebrows/eyebrow{SPEC['brow']}/*.mhclo",'Eyebrows');add('lash','eyelashes/eyelashes02/*.mhclo','Eyelashes');add('hair',f"hair/{SPEC['hair']}/*.mhclo",'Hair')
shirt=add('shirt','clothes/namuhekam_male_polo_shirt/*.mhclo','Clothes');shorts=add('shorts','clothes/mindfront_male_swimming_trunks_01/*.mhclo','Clothes');add('shoes','clothes/punkduck_tennis_shoes/*.mhclo','Clothes')
bpy.context.view_layer.update()
def act(o):bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
def co(o):a=np.empty(len(o.data.vertices)*3,np.float32);o.data.vertices.foreach_get('co',a);return a.reshape(-1,3).astype(float)
# ---- cloth: finer mesh, a little too large, falls on the body and folds
def parts(o):
    n=len(o.data.vertices);u=list(range(n))
    def f(i):
        while u[i]!=i:u[i]=u[u[i]];i=u[i]
        return i
    for e in o.data.edges:u[f(e.vertices[0])]=f(e.vertices[1])
    d={}
    for i in range(n):d.setdefault(f(i),[]).append(i)
    return sorted(d.values(),key=len,reverse=True)
def weed(o,keep):                                                                          # buttons and loose bands would fall off
    import bmesh;c=co(o);bad=set()
    for k,q in enumerate(parts(o)):print(o.name,'part',k,len(q),c[q].min(0).round(2),c[q].max(0).round(2));bad|=set(q) if not keep(k,c[q]) else set()
    bm=bmesh.new();bm.from_mesh(o.data);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.verts[i] for i in bad],context='VERTS');bmesh.ops.remove_doubles(bm,verts=[v for v in bm.verts if abs(v.co.x-.005)<.022 and v.co.y<-.02],dist=.0075);bm.to_mesh(o.data);bm.free()
def drape(o,pin,grow,lv,frames=30,off=.003):
    act(o)
    for md in list(o.modifiers):
        if md.type!='ARMATURE':o.modifiers.remove(md)
    if o.data.shape_keys:o.shape_key_clear()
    arm=[md for md in o.modifiers if md.type=='ARMATURE'][0];arm.show_viewport=False
    low=o.copy();low.data=o.data.copy();sc.collection.objects.link(low)
    def sub(q,l):act(q);sd=q.modifiers.new('sd','SUBSURF');sd.levels=l;bpy.ops.object.modifier_move_to_index(modifier='sd',index=0);bpy.ops.object.modifier_apply(modifier='sd')
    sub(o,lv);sub(low,lv-1);act(o)
    from mathutils.kdtree import KDTree;rc=co(o);kd=KDTree(len(rc));[kd.insert(v,i) for i,v in enumerate(rc)];kd.balance();ix=[kd.find(v)[1] for v in co(low)]
    c=co(o);g=o.vertex_groups.new(name='pin');w=pin(c)
    for i in range(len(c)):g.add([i],float(w[i]),'REPLACE')
    cm=o.modifiers.new('cloth','CLOTH');s=cm.settings;s.quality=5;s.mass=.16;s.tension_stiffness=12;s.compression_stiffness=6;s.shear_stiffness=3;s.bending_stiffness=.05;s.vertex_group_mass='pin';s.pin_stiffness=1;s.shrink_min=-grow;s.air_damping=2;cm.collision_settings.distance_min=off;cm.collision_settings.use_self_collision=False
    bpy.ops.object.modifier_move_to_index(modifier='cloth',index=0);cm.point_cache.frame_start=1;cm.point_cache.frame_end=frames
    for f in range(1,frames+1):sc.frame_set(f)
    bpy.context.view_layer.update();e=o.evaluated_get(bpy.context.evaluated_depsgraph_get());q=np.empty(len(e.data.vertices)*3,np.float32);e.data.vertices.foreach_get('co',q);o.modifiers.remove(cm);o.data.vertices.foreach_set('co',q);o.data.update();sc.frame_set(1);arm.show_viewport=True;o.vertex_groups.remove(o.vertex_groups['pin'])
    low.data.vertices.foreach_set('co',q.reshape(-1,3)[ix].ravel());low.data.update();nm=o.name;o.name=nm+'_hi';o.hide_render=True;low.name=nm;[m2 for m2 in low.modifiers if m2.type=='ARMATURE'][0].show_viewport=True;return low,o
col=b.modifiers.new('col','COLLISION');b.collision.thickness_outer=.004;b.collision.cloth_friction=12
for md in b.modifiers:
    if md.type=='MASK' and 'Delete' in md.name:md.show_viewport=False
SZ=(co(shirt)[:,2].min(),co(shirt)[:,2].max());weed(shirt,lambda k,q:len(q)>150 and not (len(q)<600 and q[:,2].max()<SZ[0]+.2*(SZ[1]-SZ[0])));sz=co(shirt);top=sz[:,2].max();S0=lambda c:np.clip((c[:,2]-(top-.13))/.05,0,1)*np.clip((.17-abs(c[:,0]))/.03,0,1)
shorts,shorts_hi=drape(shorts,lambda c:np.clip((c[:,2]-(c[:,2].max()-.035))/.02,0,1),.07,2)
sc2=shorts.modifiers.new('col','COLLISION');shorts.collision.thickness_outer=.004
shirt,shirt_hi=drape(shirt,lambda c:np.maximum(S0(c),np.clip((c[:,2]-(top-.055))/.02,0,1)),.10,2)
b.modifiers.remove(col);shorts.modifiers.remove(sc2)
def follow(o,src,z_hi,z_lo,most):                                                          # the lower edge of the shirt takes over how the shorts move, and lies a little outside
    from mathutils.kdtree import KDTree;sc_=co(src);kd=KDTree(len(sc_));[kd.insert(v,i) for i,v in enumerate(sc_)];kd.balance();names=[g.name for g in src.vertex_groups];c=co(o);cen=sc_.mean(0)
    for i,v in enumerate(c):
        t=float(np.clip((z_hi-v[2])/(z_hi-z_lo),0,1))*most
        if t<=0:continue
        W_={}
        for _,j,d in kd.find_n(v,4):
            for g in src.data.vertices[j].groups:W_[names[g.group]]=W_.get(names[g.group],0)+g.weight/4
        old={o.vertex_groups[g.group].name:g.weight for g in o.data.vertices[i].groups}
        for n in set(W_)|set(old):
            if n not in o.vertex_groups:o.vertex_groups.new(name=n)
            o.vertex_groups[n].add([i],old.get(n,0)*(1-t)+W_.get(n,0)*t,'REPLACE')
        d=np.array([v[0]-cen[0],v[1]-cen[1]]);d/=np.linalg.norm(d)+1e-6;q=o.data.vertices[i];q.co.x+=d[0]*.007*t;q.co.y+=d[1]*.011*t
_z=co(shorts)[:,2].max();_l=co(shirt)[:,2].min()
for q in(shirt,shirt_hi):follow(q,shorts,_z+.05,_l+.02,.92)
# ---- kit: every point of the cloth knows where it is in space; the design is painted there
W=1024
def bake_pos(o,img,kind='POSITION'):
    im=bpy.data.images.new(img,W,W,float_buffer=True);im.colorspace_settings.name='Non-Color';mt=bpy.data.materials.new('tmp');mt.use_nodes=True;n=mt.node_tree.nodes.new('ShaderNodeTexImage');n.image=im;mt.node_tree.nodes.active=n;old=list(o.data.materials);o.data.materials.clear();o.data.materials.append(mt)
    act(o);sc.render.engine='CYCLES';sc.cycles.samples=1 if kind=='POSITION' else 24;bpy.ops.object.bake(type=kind,margin=12);a=np.empty(W*W*4,np.float32);im.pixels.foreach_get(a);o.data.materials.clear();[o.data.materials.append(x) for x in old];return a.reshape(W,W,4)[...,:3].astype(float)
hexc=lambda h:np.array([int(h[i:i+2],16)/255 for i in(1,3,5)])
mix=lambda a,b_,t:a*(1-t[...,None])+b_*t[...,None];st=lambda e0,e1,x:(lambda t:t*t*(3-2*t))(np.clip((x-e0)/(e1-e0),0,1))
def noise(p,s,seed=0):
    r=np.random.RandomState(seed);o=0
    for k in range(5):d=r.normal(size=3);d/=np.linalg.norm(d);o=o+np.sin((p@d)*s*(1.4**k)+r.rand()*6.28)/(1.25**k)
    return o/3.
sh=co(shirt);z0,z1=sh[:,2].min(),sh[:,2].max();xs=.165 if m['gender']>.5 else .145
def paint_shirt(p,kit):
    x,y,z=p[...,0],p[...,1],p[...,2];h=(z-z0)/(z1-z0);ax=abs(x);front=st(.02,-.02,y);side=st(.035,.0,abs(y+.015))*st(.10,.14,ax)*st(xs+.05,xs+.02,ax)*st(.72,.66,h)
    if kit=='fade':
        c=mix(hexc('#e9eef2'),hexc('#2f7fc4'),st(.02,.34,h+noise(p,26,3)*.035));c=mix(c,hexc('#12275a'),st(.30,.66,h+noise(p,22,5)*.03));c=mix(c,hexc('#0c1a40'),st(.68,.95,h));lines=(np.abs(((h*46+noise(p,18,8)*1.2)%1)-.5)<.10)*st(.12,.30,h)*st(.62,.40,h);c=mix(c,hexc('#7fc0ea'),lines*.45);acc=hexc('#e8424f')
    elif kit=='blade':
        c=np.broadcast_to(hexc('#15171c'),p.shape).copy();d=(x*1.0+(z-z0)*.62)
        for k,(a,w,cc) in enumerate(((.12,.030,'#f0a321'),(.185,.018,'#e8641e'),(.232,.010,'#f6d36a'),(.30,.040,'#7a1d14'))):c=mix(c,hexc(cc),st(w,w*.55,abs(d-a+noise(p,34,k)*.010))*st(.02,.30,h)*st(.86,.60,h))
        acc=hexc('#f0a321')
    elif kit=='wave':
        c=np.broadcast_to(hexc('#0f6b56'),p.shape).copy();v=noise(p,30,2)*.05+h+.10*np.sin(x*17);c=mix(c,hexc('#0a3f3a'),st(.50,.62,v));c=mix(c,hexc('#b8e04c'),st(.018,.006,abs(v-.50)));c=mix(c,hexc('#36a37c'),st(.020,.008,abs(v-.42)));c=mix(c,hexc('#e9f3ee'),st(.24,.14,v));acc=hexc('#b8e04c')
    else:
        c=mix(hexc('#f4f1f5'),hexc('#e7a9cf'),st(.42,.05,h+.35*x+noise(p,24,4)*.05));c=mix(c,hexc('#7c3f98'),st(.20,-.02,h+.35*x+noise(p,24,4)*.05));acc=hexc('#7c3f98')
    c=mix(c,acc,side*.95);sl=st(.0,.012,ax-(xs+.02))                                     # side panel, shoulder piping, sleeve ends, collar
    yo=st(.0024,.0008,np.abs(z-(z1-.150-.10*ax)))*st(xs-.005,xs-.012,ax)*(y<.02);c=mix(c,np.broadcast_to(acc,c.shape),yo*.8)
    def word(txt,size,x0,zc,h_,back,colr,al=1.):
        F_=ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf',200);bb=F_.getbbox(txt);T=Image.new('L',(bb[2]+20,bb[3]-bb[1]+20));ImageDraw.Draw(T).text((10,10-bb[1]),txt,fill=255,font=F_);T=np.asarray(T,float)/255;k=T.shape[0]/h_;u=((x-x0)*(-1 if back else 1)*k+T.shape[1]/2);v=(zc-z)*k+T.shape[0]/2;ok=(u>=0)&(u<T.shape[1]-1)&(v>=0)&(v<T.shape[0]-1)&((y>.0) if back else (y<0))&(ax<xs+.01);q=np.zeros(x.shape);q[ok]=T[v[ok].astype(int),u[ok].astype(int)];return q*al
    lt=hexc('#f4f6f8') if kit!='petal' else hexc('#4a2468');c=mix(c,np.broadcast_to(lt,c.shape),word(SPEC['who'],0,0,z1-.185,.040,True,lt));c=mix(c,np.broadcast_to(lt,c.shape),word('TABLE TENNIS',0,0,z1-.25,.016,True,lt))
    e=np.hypot(x+.075,z-(z1-.185));em=st(.0135,.0122,e)*(y<0)*(1-st(.0098,.0086,e)*st(-.002,.0005,(x+.075)-(z-(z1-.185))*.6));c=mix(c,np.broadcast_to(lt,c.shape),em)
    arm=ax>xs+.045;r=ax-(np.quantile(abs(sh[:,0]),.999)-.018);c=mix(c,acc,(arm&(r>-.004)&(r<.004)).astype(float));c=mix(c,acc if kit!='petal' else hexc('#7c3f98'),st(z1-.052,z1-.046,z)*(ax<.10)*.0)
    return c
from PIL import Image,ImageDraw,ImageFont
def folds(low,hi,name):
    im=bpy.data.images.new(name,W,W,float_buffer=True);im.colorspace_settings.name='Non-Color';mt=bpy.data.materials.new('tmpn');mt.use_nodes=True;n=mt.node_tree.nodes.new('ShaderNodeTexImage');n.image=im;mt.node_tree.nodes.active=n;old=list(low.data.materials);low.data.materials.clear();low.data.materials.append(mt);hi.hide_render=False
    for q in(low,hi):
        for f in q.data.polygons:f.use_smooth=True
    bpy.ops.object.select_all(action='DESELECT');hi.select_set(True);low.select_set(True);bpy.context.view_layer.objects.active=low;sc.render.engine='CYCLES';sc.cycles.samples=4;bk=sc.render.bake;bk.use_selected_to_active=True;bk.cage_extrusion=.012;bpy.ops.object.bake(type='NORMAL',margin=12,use_selected_to_active=True,cage_extrusion=.012);bk.use_selected_to_active=False;hi.hide_render=True
    im.filepath_raw=f'{OUT}/{NAME}_{name}.png';im.file_format='PNG';im.save();low.data.materials.clear();[low.data.materials.append(x) for x in old];return im
def finish(o,design,name,rough,hi=None):
    nim=folds(o,hi,name+'_n') if hi else None
    p=bake_pos(o,name+'p');ao=bake_pos(o,name+'a','AO')[...,:1];c=design(p);weave=1+.035*(((np.indices((W,W)).sum(0)%4)<2)-.5)[...,None];c=np.clip(c*weave*(.42+.58*np.clip(ao,0,1)**.8),0,1);a=np.concatenate([c,np.ones((W,W,1))],2)
    im=bpy.data.images.new(name,W,W);im.pixels.foreach_set(a.astype(np.float32).ravel());im.filepath_raw=f'{OUT}/{NAME}_{name}.png';im.file_format='PNG';im.save();mt=bpy.data.materials.new(name);mt.use_nodes=True;N,K=mt.node_tree.nodes,mt.node_tree.links;t=N.new('ShaderNodeTexImage');t.image=im;K.new(t.outputs[0],N['Principled BSDF'].inputs['Base Color']);N['Principled BSDF'].inputs['Roughness'].default_value=rough
    if nim:t2=N.new('ShaderNodeTexImage');t2.image=nim;nm=N.new('ShaderNodeNormalMap');K.new(t2.outputs[0],nm.inputs['Color']);K.new(nm.outputs[0],N['Principled BSDF'].inputs['Normal'])
    o.data.materials.clear();o.data.materials.append(mt)
    for f in o.data.polygons:f.use_smooth=True;f.material_index=0
finish(shirt,lambda p:paint_shirt(p,SPEC['kit']),'shirt',.78,shirt_hi)
SC={'fade':('#101b3e','#e8424f'),'blade':('#121317','#f0a321'),'wave':('#0a2f2d','#b8e04c'),'petal':('#3b2150','#e7a9cf')}[SPEC['kit']]
finish(shorts,lambda p:mix(np.broadcast_to(hexc(SC[0]),p.shape),hexc(SC[1]),st(.010,.006,abs(p[...,1]-.01+.10*(p[...,2]-shorts_z)))*st(.09,.11,abs(p[...,0]))),'shorts',.7,shorts_hi) if (shorts_z:=float(co(shorts)[:,2].min())) is not None else None
# ---- skin under the cloth is not needed
if b.data.shape_keys:                                                                      # the body as it is shaped, not the neutral one
    _k=b.shape_key_add(name='_mix',from_mix=True);bc=np.empty(len(b.data.vertices)*3,np.float32);_k.data.foreach_get('co',bc);bc=bc.reshape(-1,3).astype(float);b.shape_key_remove(_k)
else:bc=co(b)
vg=b.vertex_groups.new(name='hide');sh=co(shirt);so=co(shorts);hz=so[:,2].min()+.075;nz=rig.data.bones['neck_01'].head_local.z;sl=np.quantile(abs(sh[:,0]),.999);arm_=sh[abs(sh[:,0])>sl-.03];ids=[i for i,q in enumerate(bc) if (hz<q[2]<nz-.085 and abs(q[0])<xs-.005) or (xs-.005<=abs(q[0])<sl-.10 and q[2]>arm_[:,2].min()-.02) or (hz<q[2]<so[:,2].max()+.02 and abs(q[0])<.30)];vg.add(ids,1,'REPLACE');mk=b.modifiers.new('hideshirt','MASK');mk.vertex_group='hide';mk.invert_vertex_group=True
for md in b.modifiers:
    if md.type=='MASK':md.show_viewport=md.show_render=not ('Delete' in md.name and 'trunks' in md.name)
def regrade(o,fn,name,size):
    for sl_ in o.material_slots:
        for n in sl_.material.node_tree.nodes:
            if n.type=='TEX_IMAGE' and n.image and n.image.size[0]>8 and not any(q in n.image.name.lower() for q in('norm','bump','spec','_n')):
                src=Image.open(bpy.path.abspath(n.image.filepath)).convert('RGBA').resize((size,size),3);a=np.asarray(src,float)/255;a=fn(a);pth=f'{OUT}/{NAME}_{name}.png';Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).save(pth);n.image=bpy.data.images.load(pth,check_existing=False);return
from PIL import ImageFilter
def skin(a):                                                                               # one tone from head to foot: half of the slow change of colour is taken out
    lo=np.stack([np.asarray(Image.fromarray((a[...,k]*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(90)),float)/255 for k in range(3)],-1);tone=hexc(SPEC.get('tone','#cf9f82'));q=a.copy();q[...,:3]=a[...,:3]*(1-.62+.62*tone/np.maximum(lo,.12));return q
def hair(a):g=a[...,:3].mean(-1,keepdims=True);q=a.copy();q[...,:3]=np.clip(.35+.65*(g/max(1e-3,float(np.median(g[a[...,3:]>.4]))))**1.25,0,4.0)*hexc(SPEC.get('hairc','#1d1817'));return q
regrade(b,skin,'skin',2048);regrade(P['hair'],hair,'hair',1024)
bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{NAME}.blend')
if 'look' in MODE:
    sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=True;sc.render.resolution_x,sc.render.resolution_y=520,900;w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.35,.42,.5,1);w.node_tree.nodes['Background'].inputs[1].default_value=.5
    for at,e in(((2,-3,3.5),230),((-3,-2,2.8),130),((0,3,3),180)):l=bpy.data.lights.new('l','AREA');l.size=1.2;l.energy=e;o=bpy.data.objects.new('l',l);o.location=at;o.rotation_euler=(Vector((0,0,1))-Vector(at)).to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(o)
    c=bpy.data.cameras.new('c');co_=bpy.data.objects.new('c',c);sc.collection.objects.link(co_);sc.camera=co_
    def shot(n,at,to,lens=70):c.lens=lens;co_.location=at;co_.rotation_euler=(Vector(to)-Vector(at)).to_track_quat('-Z','Y').to_euler();sc.render.filepath=f'{OUT}/{n}.png';bpy.ops.render.render(write_still=True)
    H=bc[:,2].max();shot(NAME+'_f',(0,-4.4,1.2),(0,0,.90),72);shot(NAME+'_q',(2.6,-3.6,1.4),(0,0,.90),72);shot(NAME+'_h',(.45,-1.7,H-.05),(0,0,H-.30),62)

if 'export' in MODE:                                                                       # what the browser loads: one file, plain materials
    for o in list(bpy.data.objects):
        if o.name.endswith('_hi') or o.type in('LIGHT','CAMERA'):bpy.data.objects.remove(o)
    ms=[o for o in bpy.data.objects if o.type=='MESH']
    for o in ms:
        act(o)
        if o.data.shape_keys:
            bpy.ops.object.shape_key_remove(all=True,apply_mix=True)
        for md in list(o.modifiers):
            if md.type=='MASK':
                if md.show_viewport:bpy.ops.object.modifier_apply(modifier=md.name)
                else:o.modifiers.remove(md)
        for g in list(o.vertex_groups):
            if g.name not in rig.data.bones:o.vertex_groups.remove(g)
        bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL',limit=4);bpy.ops.object.vertex_group_normalize_all(lock_active=False)
        for f in o.data.polygons:f.use_smooth=True
    for o in ms:                                                                           # base colour and normal picture only
        for sl_ in o.material_slots:
            m0=sl_.material;I=[n.image for n in m0.node_tree.nodes if n.type=='TEX_IMAGE' and n.image] if m0 and m0.node_tree else [];nrm=[i for i in I if '_n' in i.name or 'norm' in i.name.lower()];colr=[i for i in I if i not in nrm and not any(q in i.name.lower() for q in('bump','spec'))]
            k=o.name;mt=bpy.data.materials.new('p_'+k);mt.use_nodes=True;N,K=mt.node_tree.nodes,mt.node_tree.links;bs=N['Principled BSDF'];bs.inputs['Roughness'].default_value={'body':.52,'shirt':.78,'shorts':.72,'hair':.55,'eyes':.08,'shoes':.55}.get(k,.7)
            if colr:
                i=colr[0];cap={'body':1536,'shirt':1024,'shorts':512,'hair':1024,'shoes':1024}.get(k,512)
                if i.size[0]>cap:i=i.copy();i.scale(cap,cap)
                t=N.new('ShaderNodeTexImage');t.image=i;K.new(t.outputs[0],bs.inputs['Base Color'])
                if k in('hair','brow','lash','eyes'):K.new(t.outputs[1],bs.inputs['Alpha']);mt.blend_method='CLIP' if k=='hair' else 'BLEND'
            if nrm:i=nrm[0].copy();i.scale(1024 if k=='shirt' else 512,1024 if k=='shirt' else 512);t=N.new('ShaderNodeTexImage');t.image=i;i.colorspace_settings.name='Non-Color';q=N.new('ShaderNodeNormalMap');K.new(t.outputs[0],q.inputs['Color']);K.new(q.outputs[0],bs.inputs['Normal'])
            sl_.material=mt;print(k,[x.name for x in colr],[x.name for x in nrm],len(o.data.polygons))
    bpy.ops.object.select_all(action='DESELECT');[o.select_set(True) for o in ms+[rig]];bpy.context.view_layer.objects.active=rig
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{NAME}.glb',use_selection=True,export_image_format='WEBP',export_image_quality=82,export_animations=False,export_morph=False,export_skins=True,export_yup=True,export_apply=False);print('EXPORTED',NAME)
