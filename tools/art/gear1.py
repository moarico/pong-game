# Guns, boats, bus and crates, step 1: glb -> triangles in three.js space (forward -z, metres), and their texture sheets.
import json,struct,sys,io,os,numpy as np
try: from PIL import Image
except ImportError: pass  # Blender only wants the tables
if __name__=='__main__': S,OUT=sys.argv[1]+'/',sys.argv[2]+'/'; os.makedirs(OUT,exist_ok=True)
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def quat(q): x,y,z,w=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def load(n):
    b=open(f'{S}{n}.glb','rb').read(); l=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+l].decode('utf8','replace')); B=b[28+l:]
    def acc(i):
        a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]; t=CT[a['componentType']]; c=NC[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride') or np.dtype(t).itemsize*c
        r=np.lib.stride_tricks.as_strided(np.frombuffer(B,np.uint8,offset=o,count=st*(a['count']-1)+np.dtype(t).itemsize*c),(a['count'],np.dtype(t).itemsize*c),(st,1)).copy().view(t).reshape(-1,c)
        return r.astype(float)/{5121:255,5123:65535,5120:127,5122:32767}[a['componentType']] if a.get('normalized') else r
    def img(t):
        if t is None: return None
        i=g['images'][g['textures'][t['index']]['source']]; v=g['bufferViews'][i['bufferView']]; o=v.get('byteOffset',0); return Image.open(io.BytesIO(B[o:o+v['byteLength']])).convert('RGB')
    parts=[]
    def walk(i,M):
        d=g['nodes'][i]; m=np.eye(4)
        if 'matrix' in d: m=np.array(d['matrix'],float).reshape(4,4).T
        else: m[:3,:3]=quat(d.get('rotation',[0,0,0,1]))*np.array(d.get('scale',[1,1,1])); m[:3,3]=d.get('translation',[0,0,0])
        M=M@m
        if 'mesh' in d:
            for p in g['meshes'][d['mesh']]['primitives']:
                a=p['attributes']; P=acc(a['POSITION']).astype(float); I=acc(p['indices']).reshape(-1).astype(int) if 'indices' in p else np.arange(len(P)); N=acc(a['NORMAL']).astype(float) if 'NORMAL' in a else np.zeros_like(P); U=acc(a['TEXCOORD_0']).astype(float) if 'TEXCOORD_0' in a else np.zeros((len(P),2))
                if np.linalg.det(M[:3,:3])<0: I=I.reshape(-1,3)[:,::-1].reshape(-1)
                N=N@np.linalg.inv(M[:3,:3]); parts.append(((d.get('name') or '')+'|'+(g['meshes'][d['mesh']].get('name') or ''),p.get('material',0),(P@M[:3,:3].T+M[:3,3])[I],(N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-9))[I],U[I]))
        for c in d.get('children',[]): walk(c,M)
    for r in g['scenes'][g.get('scene',0)]['nodes']: walk(r,np.eye(4))
    return g,parts,img
SPEC=dict(ar=(+1,.92),ar_h=(+1,.95),shotgun=(+1,.97),shotgun_h=(+1,.86),smg=(-1,.70),smg_h=(-1,.74),pistol=(-1,.235),pistol_h=(-1,.30),sniper=(-1,1.32),sniper_h=(-1,1.36),rocket=(+1,1.12),lmg=(-1,1.05),lmg_h=(-1,1.08),jetski=(+1,3.3),speedboat=(-1,7.0),ammobox=(1,.42),supply=(1,1.7),bus=(1,10.5))
# where each textured material sits on the thing's sheet: x, y, w, h
TILES=dict(ar=[(0,0,1,.8),(0,.8,1,.2)],smg_h=[(0,0,1,.5),(0,.5,.5,.5),(.5,.5,.5,.5)],pistol_h=[(0,0,.5,.5),(.5,0,.5,.5),(0,.5,.5,.5),None],shotgun_h=[(0,0,1,1),None],pistol=[(0,0,1,1),None],rocket=[(0,0,.5,.5),(.5,0,.25,.5),(.75,0,.25,.5),(0,.5,.25,.5),(.25,.5,.25,.5),(.5,.5,.5,.5)],bus=[None,None,None,(0,0,.5,1),(.5,0,.5,1)]+[None]*15,speedboat=[None]*23)
def sheets(n,mats,img,OUT):
    t=TILES.get(n,[(0,0,1,1)]); C=Image.new('RGB',(1024,1024),(90,90,90)); X=np.zeros((512,512,3),np.float32)+.5
    for m,r in zip(mats,t):
        if r is None: continue
        p=m.get('pbrMetallicRoughness',{}); a,b,c,d=[int(v*1024) for v in r]; im=img(p.get('baseColorTexture')); C.paste(im.resize((c,d),Image.LANCZOS),(a,b)); e,f,g,h=[int(v*512) for v in r]; O=lambda i:np.asarray(i.resize((g,h),Image.LANCZOS)).astype(np.float32)/255
        q=img(p.get('metallicRoughnessTexture')); k=img(m.get('normalTexture')); q=O(q) if q else None; ro=q[...,1]*p.get('roughnessFactor',1) if q is not None else np.full((h,g),.36); me=q[...,2]*p.get('metallicFactor',1) if q is not None else np.zeros((h,g)); N=O(k) if k else np.full((h,g,3),.5)
        X[f:f+h,e:e+g]=np.stack([N[...,0],N[...,1],np.where(me>.5,.55+ro*.45,ro*.45)],2)
    if any(t): C.save(OUT+n+'_c.png'); Image.fromarray((np.clip(X,0,1)*255).round().astype(np.uint8)).save(OUT+n+'_n.png')
if __name__=='__main__':
    for n in sys.argv[3:]:
        g,parts,img=load(n); sg,L=SPEC[n]; A=np.concatenate([p[2] for p in parts]); e=A.max(0)-A.min(0); k=0 if e[0]>e[2] else 2
        if n in('ammobox','supply'): R=np.eye(3)
        else: # forward axis (sign in Blender terms: +x or +y; three z = -blender y)
            f=np.zeros(3); f[k]=sg if k==0 else -sg; z=-f; y=np.array([0,1,0.]); R=np.stack([np.cross(y,z),y,z])
        sc=L/e.max(); P=A@R.T*sc; c=(P.min(0)+P.max(0))/2; mats=g.get('materials',[])
        json.dump([[q[0],q[1],len(q[2])//3] for q in parts],open(OUT+n+'.json','w'))
        T=np.concatenate([np.full(len(q[2])//3,q[1]) for q in parts]); W=np.concatenate([np.full(len(q[2])//3,i) for i,q in enumerate(parts)]); N=np.concatenate([q[3] for q in parts])@R.T; U=np.concatenate([q[4] for q in parts]); P=P-c
        cols=np.zeros((len(P),3)); sheets(n,mats,img,OUT)
        for i,m in enumerate(mats):
            r=m.get('pbrMetallicRoughness',{}); s=np.repeat(T==i,3); im=img(r.get('baseColorTexture')); f=np.array(r.get('baseColorFactor',[1,1,1,1])[:3])
            if im is None: cols[s]=f**(1/2.2)*255
            else: a=np.asarray(im); u=U[s]%1; cols[s]=a[(u[:,1]*(a.shape[0]-1)).astype(int),(u[:,0]*(a.shape[1]-1)).astype(int)]*f**(1/2.2)
        np.savez(OUT+n+'.npz',P=P,N=N,U=U,T=T,W=W,C=cols,F=np.array([[*(m.get('pbrMetallicRoughness',{}).get('baseColorFactor',[1,1,1,1])[:3]),m.get('pbrMetallicRoughness',{}).get('metallicFactor',1),m.get('pbrMetallicRoughness',{}).get('roughnessFactor',1)] for m in mats])); print(n,'ext',np.round(P.max(0)-P.min(0),3),'uv',U.min(0).round(2),U.max(0).round(2),len(T),'axis',k)
