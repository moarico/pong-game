'use strict';
/* ====== VEHICLES: fighter jets, a battleship, a destroyer and patrol boats you can take out ====== */
// models are built from boxes merged into a few meshes, so a whole warship costs a handful of draw calls
const _mbM=new THREE.Matrix4(), _mbQ=new THREE.Quaternion(), _mbE=new THREE.Euler(), _mbS=new THREE.Vector3(), _mbP=new THREE.Vector3(),
      _mbV=new THREE.Vector3(), _mbN=new THREE.Vector3(), _mbNM=new THREE.Matrix3(), _mbC=new THREE.Color(), _unitBox=new THREE.BoxGeometry(1,1,1);
function mergeBoxes(parts){                                 // part: [x,y,z, w,h,d, colour, rx,ry,rz]
  const bp=_unitBox.attributes.position.array, bn=_unitBox.attributes.normal.array, bi=_unitBox.index.array, n=parts.length;
  const pos=new Float32Array(n*72), nrm=new Float32Array(n*72), col=new Float32Array(n*72), ix=new Uint32Array(n*36);
  parts.forEach(function(p,k){
    _mbE.set(p[7]||0,p[8]||0,p[9]||0); _mbQ.setFromEuler(_mbE); _mbS.set(p[3],p[4],p[5]); _mbP.set(p[0],p[1],p[2]);
    _mbM.compose(_mbP,_mbQ,_mbS); _mbNM.getNormalMatrix(_mbM); _mbC.setHex(p[6]).convertSRGBToLinear();
    for(let i=0;i<24;i++){
      _mbV.set(bp[i*3],bp[i*3+1],bp[i*3+2]).applyMatrix4(_mbM); _mbN.set(bn[i*3],bn[i*3+1],bn[i*3+2]).applyMatrix3(_mbNM).normalize();
      const o=(k*24+i)*3; pos[o]=_mbV.x; pos[o+1]=_mbV.y; pos[o+2]=_mbV.z; nrm[o]=_mbN.x; nrm[o+1]=_mbN.y; nrm[o+2]=_mbN.z;
      col[o]=_mbC.r; col[o+1]=_mbC.g; col[o+2]=_mbC.b;
    }
    for(let i=0;i<36;i++) ix[k*36+i]=k*24+bi[i];
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setAttribute('normal',new THREE.BufferAttribute(nrm,3));
  g.setAttribute('color',new THREE.BufferAttribute(col,3)); g.setIndex(new THREE.BufferAttribute(ix,1)); g.computeBoundingSphere();
  return g;
}
const VMAT={paint:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.18}),
            matte:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.05}),
            glass:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.06,metalness:.9}),
            glow:new THREE.MeshBasicMaterial({vertexColors:true,color:new THREE.Color(3.5,3.5,3.5)})};
function vmesh(parts,mat){ const m=new THREE.Mesh(mergeBoxes(parts),mat); m.castShadow=true; m.receiveShadow=true; return m; }
const flameGeo=new THREE.ConeGeometry(.34,1,10,1,true); flameGeo.rotateX(Math.PI/2); flameGeo.translate(0,0,.5);
const flameMat=new THREE.MeshBasicMaterial({color:new THREE.Color(5,2.2,.7),transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
const flameCoreMat=new THREE.MeshBasicMaterial({color:new THREE.Color(2.2,3.2,6),transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
