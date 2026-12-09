// The Floor 12 walkthrough: one camera from the tower, through the curved bay of the chosen floor, into the residence, and back
// out the same way to the tower page with the same floor chosen. The scene (tower, bay and furnished interior) is the supplied
// Aurelle walkthrough prototype (Downloads/Aurelle-Tower-Web-Claude, site/world.js), kept as it was apart from the edits marked
// below; its floor list, names, plans, prices, availability and links come from the project file (aurelle/property.json).
// The interior is one illustrative layout and the skyline is not a verified view: both stay labelled as concept views.
import * as THREE from '../../vendor/three.module.min.js'

const T=THREE,$=id=>document.getElementById(id),V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),smo=x=>x*x*(3-2*x);
let seed=53417;function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.05,4000),mat={},geo={},batch=new Map(),floors=[],ray=new T.Raycaster(),room=new T.Group(),interiorPent=new T.Group(),envelopes=[],floorPitch=3.65;
let renderer,ready=false,selected=12,hover=0,inside=false,current='Great Room',tour=null,paused=false,raf=0,prev=0;
const stage=$('stage');
const {BoxGeometry,Vector3}=T;
const _tempNormal = new Vector3();

function getUv( faceDirVector, normal, uvAxis, projectionAxis, radius, sideLength ) {

	const totArcLength = 2 * Math.PI * radius / 4;

	// length of the planes between the arcs on each axis
	const centerLength = Math.max( sideLength - 2 * radius, 0 );
	const halfArc = Math.PI / 4;

	// Get the vector projected onto the Y plane
	_tempNormal.copy( normal );
	_tempNormal[ projectionAxis ] = 0;
	_tempNormal.normalize();

	// total amount of UV space alloted to a single arc
	const arcUvRatio = 0.5 * totArcLength / ( totArcLength + centerLength );

	// the distance along one arc the point is at
	const arcAngleRatio = 1.0 - ( _tempNormal.angleTo( faceDirVector ) / halfArc );

	if ( Math.sign( _tempNormal[ uvAxis ] ) === 1 ) {

		return arcAngleRatio * arcUvRatio;

	} else {

		// total amount of UV space alloted to the plane between the arcs
		const lenUv = centerLength / ( totArcLength + centerLength );
		return lenUv + arcUvRatio + arcUvRatio * ( 1.0 - arcAngleRatio );

	}

}

class RoundedBoxGeometry extends BoxGeometry {

	constructor( width = 1, height = 1, depth = 1, segments = 2, radius = 0.1 ) {

		// ensure segments is odd so we have a plane connecting the rounded corners
		segments = segments * 2 + 1;

		// ensure radius isn't bigger than shortest side
		radius = Math.min( width / 2, height / 2, depth / 2, radius );

		super( 1, 1, 1, segments, segments, segments );

		// if we just have one segment we're the same as a regular box
		if ( segments === 1 ) return;

		const geometry2 = this.toNonIndexed();

		this.index = null;
		this.attributes.position = geometry2.attributes.position;
		this.attributes.normal = geometry2.attributes.normal;
		this.attributes.uv = geometry2.attributes.uv;

		//

		const position = new Vector3();
		const normal = new Vector3();

		const box = new Vector3( width, height, depth ).divideScalar( 2 ).subScalar( radius );

		const positions = this.attributes.position.array;
		const normals = this.attributes.normal.array;
		const uvs = this.attributes.uv.array;

		const faceTris = positions.length / 6;
		const faceDirVector = new Vector3();
		const halfSegmentSize = 0.5 / segments;

		for ( let i = 0, j = 0; i < positions.length; i += 3, j += 2 ) {

			position.fromArray( positions, i );
			normal.copy( position );
			normal.x -= Math.sign( normal.x ) * halfSegmentSize;
			normal.y -= Math.sign( normal.y ) * halfSegmentSize;
			normal.z -= Math.sign( normal.z ) * halfSegmentSize;
			normal.normalize();

			positions[ i + 0 ] = box.x * Math.sign( position.x ) + normal.x * radius;
			positions[ i + 1 ] = box.y * Math.sign( position.y ) + normal.y * radius;
			positions[ i + 2 ] = box.z * Math.sign( position.z ) + normal.z * radius;

			normals[ i + 0 ] = normal.x;
			normals[ i + 1 ] = normal.y;
			normals[ i + 2 ] = normal.z;

			const side = Math.floor( i / faceTris );

			switch ( side ) {

				case 0: // right

					// generate UVs along Z then Y
					faceDirVector.set( 1, 0, 0 );
					uvs[ j + 0 ] = getUv( faceDirVector, normal, 'z', 'y', radius, depth );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'z', radius, height );
					break;

				case 1: // left

					// generate UVs along Z then Y
					faceDirVector.set( - 1, 0, 0 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'z', 'y', radius, depth );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'z', radius, height );
					break;

				case 2: // top

					// generate UVs along X then Z
					faceDirVector.set( 0, 1, 0 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'x', 'z', radius, width );
					uvs[ j + 1 ] = getUv( faceDirVector, normal, 'z', 'x', radius, depth );
					break;

				case 3: // bottom

					// generate UVs along X then Z
					faceDirVector.set( 0, - 1, 0 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'x', 'z', radius, width );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'z', 'x', radius, depth );
					break;

				case 4: // front

					// generate UVs along X then Y
					faceDirVector.set( 0, 0, 1 );
					uvs[ j + 0 ] = 1.0 - getUv( faceDirVector, normal, 'x', 'y', radius, width );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'x', radius, height );
					break;

				case 5: // back

					// generate UVs along X then Y
					faceDirVector.set( 0, 0, - 1 );
					uvs[ j + 0 ] = getUv( faceDirVector, normal, 'x', 'y', radius, width );
					uvs[ j + 1 ] = 1.0 - getUv( faceDirVector, normal, 'y', 'x', radius, height );
					break;

			}

		}

	}

}


function material(id,opt){return mat[id]=new T.MeshStandardMaterial(opt)}
function grain(type){let c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),im=g.createImageData(256,256);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){let v,n=random()-.5, rgb;
 if(type==='oak'){v=8*Math.sin(x*.27+1.5*Math.sin(y*.023+x*.09))+4*Math.sin(x*1.4+2*Math.sin(y*.06))+n*11;rgb=[153,105,66]}
 else if(type==='stone'){let f=Math.sin((x+y*1.2)*.035+1.8*Math.sin(y*.035)+.3*Math.sin(x*.105));v=9*Math.sin(y*.034+x*.06)-24*Math.pow(Math.max(0,1-Math.abs(f)),10)+n*7;rgb=[224,211,187]}
 else{v=n*13+5*Math.sin(x*Math.PI/2)*Math.sin(y*Math.PI/2);rgb=[206,192,166]}
 let i=(y*256+x)*4;for(let k=0;k<3;k++)im.data[i+k]=rgb[k]+v;im.data[i+3]=255}
 g.putImageData(im,0,0);let tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex}
const oak=material('oak',{map:grain('oak'),roughness:.64}),stone=material('stone',{map:grain('stone'),roughness:.43}),fabric=material('fabric',{map:weave(),roughness:.96});
// a woven upholstery texture (fine warp and weft over a soft slub), repeated so the weave reads at phone distance
function weave(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#d9ccb6';g.fillRect(0,0,128,128);
 for(let y=0;y<128;y+=2)for(let x=0;x<128;x+=2){const o=((x>>1)+(y>>1))%2,n=(random()-.5)*14;g.fillStyle=`rgba(${o?120:255},${o?100:250},${o?80:240},${.07+(n+7)/140})`;g.fillRect(x,y,2,2)}
 for(let i=0;i<40;i++){g.fillStyle='rgba(110,90,70,.06)';g.fillRect(0,random()*128,128,1+random()*2)}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(4,4);return t}
// Surfaces painted on a canvas with a matching normal map (from a height canvas), for world-scaled UVs: linen, bouclé, travertine.
function surface(S,paint){const c=document.createElement('canvas'),h=document.createElement('canvas');c.width=c.height=h.width=h.height=S;paint(c.getContext('2d'),h.getContext('2d'),S);
 const hd=h.getContext('2d').getImageData(0,0,S,S).data,n=document.createElement('canvas');n.width=n.height=S;const ng=n.getContext('2d'),nd=ng.createImageData(S,S),H=(x,y)=>hd[((((y%S)+S)%S)*S+(((x%S)+S)%S))*4]/255;
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){const dx=(H(x+1,y)-H(x-1,y))*2,dy=(H(x,y+1)-H(x,y-1))*2,l=Math.hypot(dx,dy,1),i=(y*S+x)*4;nd.data[i]=128-127*dx/l;nd.data[i+1]=128+127*dy/l;nd.data[i+2]=255/l;nd.data[i+3]=255}
 ng.putImageData(nd,0,0);const map=new T.CanvasTexture(c),normal=new T.CanvasTexture(n);map.colorSpace=T.SRGBColorSpace;for(const t of [map,normal]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8}return{map,normal}}
const linen=surface(512,(g,h,S)=>{g.fillStyle='#ebe3d4';g.fillRect(0,0,S,S);h.fillStyle='#7a7a7a';h.fillRect(0,0,S,S);
 for(let y=0;y<S;y+=3){const w=1.2+random()*1.2,t=(random()-.5)*12;g.fillStyle=`rgba(${t>0?255:150},${t>0?251:136},${t>0?243:114},${.05+Math.abs(t)/140})`;g.fillRect(0,y,S,w);h.fillStyle=`rgba(255,255,255,${.22+random()*.2})`;h.fillRect(0,y,S,w)}
 for(let x=0;x<S;x+=3){const w=1.2+random()*1.2;g.fillStyle=`rgba(125,108,86,${.05+random()*.06})`;g.fillRect(x,0,w,S);h.fillStyle=`rgba(255,255,255,${.22+random()*.2})`;h.fillRect(x,0,w,S)}
 for(let i=0;i<45;i++){const y=random()*S,x=random()*S,L=20+random()*110;g.fillStyle='rgba(150,130,104,.1)';g.fillRect(x,y,L,2);g.fillRect(x-S,y,L,2);h.fillStyle='rgba(255,255,255,.5)';h.fillRect(x,y,L,2);h.fillRect(x-S,y,L,2)}});
const boucle=surface(512,(g,h,S)=>{g.fillStyle='#c2b296';g.fillRect(0,0,S,S);h.fillStyle='#585858';h.fillRect(0,0,S,S);
 for(let i=0;i<9500;i++){const x=random()*S,y=random()*S,r=1.6+random()*2.6,v=random();g.fillStyle=v<.55?'rgba(236,227,210,.42)':'rgba(140,124,100,.34)';g.beginPath();g.arc(x,y,r,0,7);g.fill();h.fillStyle=`rgba(255,255,255,${.3+random()*.35})`;h.beginPath();h.arc(x,y,r*.8,0,7);h.fill()}});
const trav=surface(512,(g,h,S)=>{g.fillStyle='#dccbae';g.fillRect(0,0,S,S);h.fillStyle='#c8c8c8';h.fillRect(0,0,S,S);
 for(let y=0;y<S;y++){const v=Math.sin(y*.09+3*Math.sin(y*.013))*.5+.5;g.fillStyle=`rgba(${168+v*44},${146+v*38},${114+v*28},.2)`;g.fillRect(0,y,S,1)}
 for(let i=0;i<950;i++){const x=random()*S,y=random()*S,w=2+random()*11,hh=1+random()*2.2;g.fillStyle='rgba(118,97,70,.42)';g.fillRect(x,y,w,hh);h.fillStyle='rgba(0,0,0,.85)';h.fillRect(x,y,w,hh)}});
const linenM=new T.MeshPhysicalMaterial({map:linen.map,color:0xdcd0bd,normalMap:linen.normal,normalScale:new T.Vector2(1.1,1.1),roughness:.92,sheen:.35,sheenRoughness:.7,sheenColor:new T.Color(0xfff2df)});
const linenClay=linenM.clone();linenClay.color.set(0xd59c7b);
const rugM=new T.MeshStandardMaterial({map:boucle.map,normalMap:boucle.normal,normalScale:new T.Vector2(1,1),roughness:1});
const travM=new T.MeshStandardMaterial({map:trav.map,normalMap:trav.normal,normalScale:new T.Vector2(.55,.55),roughness:.6});
const shadeM=new T.MeshStandardMaterial({color:0xf1e4cc,emissive:0xffd6a0,emissiveIntensity:.7,roughness:.9,side:T.DoubleSide});
// wood: grain runs along each face's long side at one real scale (a 512 px tile is about 0.8 m of walnut), never stretched over a box
const WOOD=new Set(),WOOD_TILE=.8;
function faceUV(a,b2,sa,sb,tex,wood){return wood&&sa>sb?[b2/tex,a/tex]:[a/tex,b2/tex]}
// an upholstered or stone form with real rounded edges (not a scaled unit box), world-scaled texture, and an optional crown that
// falls away at its edges, so two cushions side by side meet in a soft valley
function soft(par,m,x,y,z,w,h,d,{r=.05,crown=0,ry=0,rx=0,tex=.3,sag=0,bulge=0}={}){if(typeof m==='string')m=mat[m];const wood=WOOD.has(m);if(wood)tex=WOOD_TILE;const g=new RoundedBoxGeometry(w,h,d,4,Math.min(r,w/2-.002,h/2-.002,d/2-.002));
 const P=g.attributes.position,N=g.attributes.normal,U=g.attributes.uv,n0=N.array.slice(),top=[];
 for(let i=0;i<P.count;i++){const px=P.getX(i),py=P.getY(i),pz=P.getZ(i),ax=Math.abs(n0[i*3]),ay=Math.abs(n0[i*3+1]),az=Math.abs(n0[i*3+2]);
  U.setXY(i,...faceUV(...(ax>=ay&&ax>=az?[pz,py,d,h]:ay>=az?[px,pz,w,d]:[px,py,w,h]),tex,wood));
  if((crown||sag)&&py>0){P.setY(i,py+(crown*Math.max(0,1-(2*px/w)**2)*Math.max(0,1-(2*pz/d)**2)-sag*Math.exp(-((px/(w*.32))**2+((pz-d*.08)/(d*.34))**2)))*(py/(h/2)));if(n0[i*3+1]>.5)top.push(i)}
  if(bulge&&pz>0){P.setZ(i,pz+bulge*Math.max(0,1-(2*px/w)**2)*Math.max(0,1-(2*py/h)**2)*(pz/(d/2)));if(n0[i*3+2]>.5)top.push(i)}}
 if(crown||sag||bulge){g.computeVertexNormals();const keep=new Set(top);for(let i=0;i<P.count;i++)if(!keep.has(i))N.setXYZ(i,n0[i*3],n0[i*3+1],n0[i*3+2])}
 const mesh=new T.Mesh(g,typeof m==='string'?mat[m]:m);mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,0);mesh.castShadow=mesh.receiveShadow=true;par.add(mesh);return mesh}
for(const [k,c] of Object.entries({ivory:0xf2e8d5,plaster:0xe2d1b7,slab:0xc9bba3,trim:0x8c7154,metal:0x343b36,brass:0xb29461,ink:0x172a2c,clay:0xae7054,rug:0xaa9b80,darkwood:0x584032,leaf:0x647654,stem:0x5b5038,glass:0x748b8d,book:0xcaa27d,soil:0x9e9584,cushion:0xa57e62,water:0x7a9ba5}))material(k,{color:c,roughness:k==='brass'?.35:.76,metalness:k==='brass'?.25:0});
WOOD.add(oak).add(mat.darkwood);
{const t=grain('stone');t.wrapS=t.wrapT=T.RepeatWrapping;mat.slab.map=t;mat.slab.roughness=.62} // the balcony deck in the same honed stone as the floor inside
mat.lamp=new T.MeshBasicMaterial({color:0xffe5ad});mat.rail=new T.MeshBasicMaterial({color:0xc3dbd8,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide});
geo.round=new RoundedBoxGeometry(1,1,1,3,.13);geo.box=new T.BoxGeometry();geo.ball=new T.SphereGeometry(.5,18,12);geo.cylinder=new T.CylinderGeometry(.5,.5,1,28);geo.leaf=new T.SphereGeometry(.5,8,5);
function part(parent,form,m,x,y,z,w,h,d,rx=0,ry=0,rz=0){if(typeof m==='string')m=mat[m];if(form==='box'&&[mat.fabric,mat.cushion].includes(m))form='round';if(form==='box'&&WOOD.has(m)){woodBox(parent,m,x,y,z,w,h,d,rx,ry,rz);return}let k=parent.uuid+form+m.uuid;if(!batch.has(k))batch.set(k,{parent,geometry:geo[form],material:m,items:[]});let q=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz));batch.get(k).items.push(new T.Matrix4().compose(V(x,y,z),q,V(w,h,d)))}
function woodBox(par,m,x,y,z,w,h,d,rx,ry,rz){const g=new T.BoxGeometry(w,h,d),P=g.attributes.position,N=g.attributes.normal,U=g.attributes.uv;
 for(let i=0;i<P.count;i++){const ax=Math.abs(N.getX(i)),ay=Math.abs(N.getY(i)),px=P.getX(i),py=P.getY(i),pz=P.getZ(i);U.setXY(i,...faceUV(...(ax>.5?[pz,py,d,h]:ay>.5?[px,pz,w,d]:[px,py,w,h]),WOOD_TILE,true))}
 const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,rz);mesh.receiveShadow=par===room||par===interiorPent||!!par.userData.lit;mesh.castShadow=mesh.receiveShadow;par.add(mesh)}
const b=(par,m,x,y,z,w,h,d,...r)=>part(par,'box',m,x,y,z,w,h,d,...r);
const cyl=(par,m,x,y,z,w,h,d,...r)=>part(par,'cylinder',m,x,y,z,w,h,d,...r);
const ell=(par,m,x,y,z,w,h,d,...r)=>part(par,'ball',m,x,y,z,w,h,d,...r);
function flush(){for(const {parent,geometry,material,items} of batch.values()){let m=new T.InstancedMesh(geometry,material,items.length);items.forEach((t,i)=>m.setMatrixAt(i,t));m.computeBoundingSphere();m.receiveShadow=parent===room||parent===interiorPent||!!parent.userData.lit;m.castShadow=m.receiveShadow&&material!==mat.ceiling&&material!==stone&&material!==mat.glassPane;parent.add(m)}batch.clear()}
let contactTex;function contact(par,x,y,z,w,d,o=.5,ry=0){if(!contactTex){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.filter='blur(14px)';g.fillStyle='#000';g.fillRect(26,26,76,76);contactTex=new T.CanvasTexture(c)}
 const m=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:contactTex,transparent:true,opacity:o,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,toneMapped:false}));m.rotation.set(-Math.PI/2,0,ry);m.position.set(x,y,z);m.renderOrder=1;par.add(m)}
function line(par,a,bb,r,m){const v=bb.clone().sub(a);const mesh=new T.Mesh(new T.CylinderGeometry(r,r,v.length(),8),mat[m]);mesh.position.copy(a).lerp(bb,.5);mesh.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());par.add(mesh)}
const fy=f=>(f-1)*floorPitch+1.2;
function slabGeometry(){const pts=[],N=96;for(let i=0;i<N;i++){let t=i*2*Math.PI/N,c=Math.cos(t),s=Math.sin(t),x=11.3*Math.sign(c)*Math.pow(Math.abs(c),.54),z=7.65*Math.sign(s)*Math.pow(Math.abs(s),.52);z+=.75*Math.sin(x*.33+.8)*Math.abs(s)**2;pts.push([x,z,.18*Math.sin(x*.39+.2)*s*s])}
 let vs=[],ind=[];for(const [x,z,y] of pts)vs.push(x,y,z,x,y-.34,z,x*.86,0,z*.86,x*.86,-.16,z*.86);
 for(let i=0;i<N;i++){let a=4*i,bb=4*((i+1)%N);ind.push(a,bb,a+1,bb,bb+1,a+1,a+2,bb,a,a+2,bb+2,bb,a+3,a+1,bb+1,a+3,bb+1,bb+3);if(i>0&&i<N-1){ind.push(2,bb+2,a+2,3,a+3,bb+3)}}let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setIndex(ind);g=g.toNonIndexed();g.computeVertexNormals();const P=g.attributes.position,uv=[];for(let i=0;i<P.count;i++){const top=g.attributes.normal.getY(i)>.9;uv.push(top?P.getX(i)/2.4:.5,top?P.getZ(i)/2.4:.5)}g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return g} // unshared corners: a flat deck and a crisp edge, not one rounded normal across both
const LANDMARK=V(325,0,1600);
// the sun, low over the bay and a little to the left: the same direction lights the room and sits in the sky
const SUN=V(-.55,.24,.8).normalize();
function city(){
 let sky=new T.Mesh(new T.SphereGeometry(780,40,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{},vertexShader:'varying vec3 pos;void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 pos;void main(){vec3 d=normalize(pos);float y=d.y;vec3 haze=vec3(.91,.79,.68),blue=vec3(.34,.49,.62);vec3 c=mix(haze,blue,smoothstep(-.025,.60,y));float a=distance(d,normalize(vec3(${SUN.x.toFixed(4)},${SUN.y.toFixed(4)},${SUN.z.toFixed(4)})));c+=vec3(.24,.15,.055)*exp(-a*5.)+vec3(.65,.60,.46)*(1.-smoothstep(.018,.022,a));gl_FragColor=vec4(c,1.);}`}));
 sky.renderOrder=-1;scene.add(sky);scene.fog=new T.FogExp2(0xdccbbd,.00042);
 let water=new T.Mesh(new T.PlaneGeometry(9000,9000),new T.ShaderMaterial({vertexShader:'varying vec3 wp;void main(){vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',fragmentShader:`varying vec3 wp;void main(){float d=length(wp.xz-cameraPosition.xz);float w=sin(wp.z*4.4+1.2*sin(wp.x*.59)+sin(wp.x*1.71+wp.z*.3));float stripe=pow(max(0.,w),5.)/(1.+d*.042);vec3 v=normalize(cameraPosition-wp);float fr=pow(1.-max(v.y,0.),5.);vec3 c=mix(vec3(.15,.31,.34),vec3(.36,.5,.53),smoothstep(30.,1100.,d));c=mix(c,vec3(.62,.66,.66),fr*.55);c=mix(c,vec3(.86,.79,.71),smoothstep(1400.,4200.,d));c+=stripe*vec3(.16,.15,.12);gl_FragColor=vec4(c,1.);}`}));
 water.rotation.x=-Math.PI/2;water.position.y=-.8;scene.add(water);
 const skyM=[0x79898a,0x919594,0xaaa398,0x7c8e93,0x8898a1].map((color,i)=>material('sky'+i,{color}));
 material('land',{color:0x8f9584,roughness:1});material('sand',{color:0xd8ccb6,roughness:1});material('villa',{color:0xf0ebe2,roughness:.8});material('roof',{color:0x7d6f63,roughness:.9});
 const tones=[0xe8e3d9,0xc9c1b4,0xd8cdbb,0x8aa0a6,0x93a8a2,0x6d7a7d,0xb8b2a8].map((color,i)=>material('tw'+i,{color,roughness:.6,metalness:i===3||i===4?.15:0}));
 // the far shore across the bay (about 1.4 to 2 km out), a seawall and a dark tree line, and a city on it in layers of haze; the
 // shore dips around the landmark so that tower stands near the water. Seen from a seated eye on Floor 12 (about 41 m up), the
 // balcony hides the nearest 260 m, so the bay reads as a band of water below the skyline.
 const shore=x=>1500+240*Math.sin(x/640+.4)+90*Math.sin(x/190+1.3)-170*Math.exp(-(((x-325)/420)**2));
 {const vs=[],ix=[];let n=0;for(let x=-5200;x<=5200;x+=40){vs.push(x,2.2,shore(x),x,2.2,4000);if(n)ix.push(2*n-2,2*n-1,2*n,2*n-1,2*n+1,2*n);n++}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setIndex(ix);g.computeVertexNormals();scene.add(new T.Mesh(g,mat.land))}
 for(let x=-5200;x<=5200;x+=40){const z=shore(x);b(scene,'sand',x,1,z+2,41,3,8);b(scene,'leaf',x,6,z+22,41,8+4*Math.sin(x*.07),26)}
 const towns=[[-1750,.9],[-560,1.25],[700,1],[2150,.75]];
 for(let i=0;i<460;i++){const x=(random()*2-1)*4800,z=shore(x)+60+random()**1.3*1900;let tall=0;for(const [cx,k] of towns)tall=Math.max(tall,k*Math.exp(-(((x-cx)/520)**2))*Math.exp(-Math.max(0,z-shore(x)-200)/800));
  const H=tall>.25?60+random()**.85*210*tall:14+random()**1.6*50,w=24+random()*44,d=24+random()*44,m=tones[Math.floor(random()*tones.length)],form=random();
  if(form<.22&&H>70){cyl(scene,m,x,H/2+2,z,w,H,w);cyl(scene,'slab',x,H+5,z,w*.7,6,w*.7)}
  else if(form<.62&&H>50){let y=2,ww=w,dd=d;for(let k=0;k<3&&y<H-4;k++){const hh=k===2?H-y:(H-y)*(.5+random()*.25);b(scene,k%2?m:tones[(i+k)%tones.length],x,y+hh/2,z,ww,hh,dd);y+=hh;ww*=.8;dd*=.8}if(random()<.5)b(scene,'slab',x,y+5,z,ww*.45,10,dd*.45)}
  else b(scene,m,x,H/2+2,z,w,H,d)}
 // low islands in the middle distance (0.6 to 1 km): a seawall, villas and palms
 for(const [ix0,iz,iw,id] of [[-760,720,640,120],[640,640,520,100],[-1700,950,460,90]]){ell(scene,'land',ix0,-.2,iz,iw,4,id);ell(scene,'sand',ix0,-.5,iz,iw+20,3,id+20);
  for(let k=0;k<Math.round(iw/34);k++){const vx=ix0-iw*.42+k*34+random()*8,vz=iz+(random()-.5)*id*.35;b(scene,'villa',vx,4,vz,16,8,13);b(scene,'roof',vx,8.6,vz,17,1.2,14);
   if(random()<.85){const px=vx+11,pz=vz+7,ht=14+random()*6;cyl(scene,'stem',px,ht/2,pz,.9,ht,.9);ell(scene,'leaf',px,ht,pz,9,3.4,9)}}}
 // elsewhere around the tower (inland and to the sides), sparse massing for the outside views
 for(let i=0;i<70;i++){const a=Math.PI*(.62+random()*.76)*(random()<.5?1:-1)+Math.PI/2,r=150+random()*170,x=Math.cos(a)*r,z=Math.sin(a)*r;if(z>60)continue;const h=6+random()**1.7*46,w=5+random()*8,d=5+random()*8;
  b(scene,tones[i%tones.length],x,h/2-1,z,w,h,d);for(let j=3;j<h;j+=3.6)b(scene,'slab',x,j,z,w+.18,.3,d+.18)}
 // an illustrative landmark tower across the water, the shared target of the sofa and terrace cameras
 {const L=LANDMARK;cyl(scene,'tw5',L.x,112,L.z,38,220,38);cyl(scene,'tw3',L.x,232,L.z,30,24,30);cyl(scene,'brass',L.x,250,L.z,18,12,18);line(scene,V(L.x,256,L.z),V(L.x,300,L.z),1.2,'brass')}
 b(scene,'soil',0,-.23,0,40,.8,29);b(scene,'slab',0,.22,0,35,.42,25);
 b(scene,'soil',0,-.5,-22,64,.8,40);b(scene,'slab',0,-.05,-16.2,55,.25,4);
 for(let j=0;j<12;j++){let x=-26+j*4.7;cyl(scene,'stem',x,1.5,-18,.19,3,.19);ell(scene,'leaf',x,3.35,-18,2.85,2.6,2.4)}
 for(let i=0;i<18;i++){let x=i%2===0?-14.8:14.8,z=-11+Math.floor(i/2)*2.65;const ht=3.2+random()*.8;cyl(scene,'stem',x,ht/2,z,.17,ht,.17);for(let j=0;j<8;j++){let a=j*.785+random()*.24;part(scene,'leaf','leaf',x+Math.sin(a)*.88,ht+.04,z+Math.cos(a)*.88,.37,.16,2.4,.07,a)}}
}
let facTex,highlight,sunLight,planMode=false,detailMode=false,planRestore=null;const gallery=new T.Scene();gallery.background=new T.Color(0xe0dbce);gallery.add(new T.HemisphereLight(0xfff8ed,0xb9afa5,2));const glight=new T.DirectionalLight(0xfff2d7,2);glight.position.set(5,20,8);gallery.add(glight);
function tower(){
 let sg=slabGeometry(),strata=new T.InstancedMesh(sg,mat.slab,25);
 const pos=new T.Matrix4();for(let f=1;f<=25;f++)strata.setMatrixAt(f-1,pos.makeTranslation(0,fy(f),0));scene.add(strata);
 const sideGlass=material('sideGlass',{color:0x657f85,metalness:.22,roughness:.32});
 let wrap=new T.MeshBasicMaterial({map:facTex,color:0xe4ded3});
 for(let f=1;f<=24;f++){let y=fy(f),mid=y+1.65;
 b(scene,sideGlass,-9.97,mid,-.15,.12,3.3,12.55);b(scene,sideGlass,9.97,mid,-.15,.12,3.3,12.55);b(scene,sideGlass,0,mid,-6.4,20,3.3,.1);
 for(let z=-5;z<=5;z+=2){for(let sign of [-1,1])b(scene,'trim',sign*10.05,mid,z,.1,3.3,.08)}
 for(let x of [-7.07,7.07])b(scene,wrap,x,mid,6.24,5.82,3.3,.08);
 let plug=new T.Mesh(new T.BoxGeometry(8.36,3.35,.09),wrap);plug.position.set(0,mid,6.24);scene.add(plug);envelopes[f]=plug;
 for(let x of [-9.95,-7.05,-4.15,4.15,7.05,9.95])b(scene,'trim',x,mid,6.3,.08,3.35,.12);
 for(let j=0;j<14;j++){let x=-10.1+j*1.55,z=7.36+.72*Math.sin(x*.33+.8),rot=-Math.atan(.24*Math.cos(x*.33+.8));b(scene,'rail',x,y+.53,z,1.55,.85,.035,0,rot);b(scene,'trim',x,y+.96,z,1.56,.031,.05,0,rot);if(j%2===0)b(scene,'trim',x,y+.47,z,.032,.88,.04)}
 floors[f]=new T.Mesh(new T.BoxGeometry(21.2,3.65,14),new T.MeshBasicMaterial({visible:false}));floors[f].position.set(0,mid,0);scene.add(floors[f])}
 highlight=new T.Mesh(new T.BoxGeometry(20.9,2.86,13.3),new T.MeshBasicMaterial({color:0xffb25b,transparent:true,opacity:.60,depthWrite:false}));scene.add(highlight);
 let crest=[];for(let i=0;i<=56;i++){let t=i/56*Math.PI*2;crest.push(V(9.8*Math.cos(t),fy(25)+1.2+2.5*(1+Math.cos(t)),5.7*Math.sin(t)))}
 const cr=new T.CatmullRomCurve3(crest);scene.add(new T.Mesh(new T.TubeGeometry(cr,90,.17,9,false),mat.slab));
 for(let i=0;i<10;i++){const p=crest[Math.floor(i*56/10)];line(scene,V(p.x*.83,fy(25),p.z*.88),p,.085,'trim')}
}
const walls=[], furniture=[];
function furnish(){
 scene.add(room);room.add(interiorPent);
 function wall(x,z,w,d,m='plaster'){b(room,m,x,1.62,z,w,3.24,d);walls.push([x,z,w,d])}
 b(room,'stone',0,.01,0,20,.09,12.56);material('ceiling',{color:0xeee7d9,roughness:.9});b(room,'ceiling',0,3.32,0,20,.1,12.56);
 // Broad stone flags and negative joints, full-height oak joinery, and a clear route between rooms.
 for(let x=-8.4;x<10;x+=2.8)b(room,'rug',x,.059,0,.012,.005,12.5);
 for(let z=-5.5;z<6;z+=2.2)b(room,'rug',0,.059,z,19.9,.005,.012);
 wall(0,-6.19,19.95,.11);wall(-9.9,0,.12,12.4);wall(9.9,0,.12,12.4);
 wall(4.65,-2.57,.16,7.25,'oak');wall(4.65,5.12,.16,2.14,'oak');wall(8.65,-2.65,2.5,.15);wall(4.99,-2.65,.65,.15);
 for(let x of [-8,-4,0,4,8])for(let z of [-4.8,-.9,3.2]){cyl(room,'brass',x,3.205,z,.14,.03,.14);cyl(room,'lamp',x,3.183,z,.105,.012,.105)}
 b(room,'lamp',-2.5,3.14,-6.01,14.5,.065,.06);b(room,'lamp',-9.69,3.14,0,.05,.055,12.05);
 function art(x,y,z,w,h){b(room,'darkwood',x,y,z,w+.09,h+.09,.06);b(room,'ivory',x,y,z+.04,w,h,.022);ell(room,'clay',x-.09*w,y+.08*h,z+.069,.64*w,.63*h,.014);b(room,'ink',x+.14*w,y-.18*h,z+.083,.34*w,.28*h,.015)}
 art(1.95,1.88,-6.08,1.95,1.35);
 for(let i=0;i<6;i++){let x=-8.85+i*1.13;b(room,'oak',x,.51,-5.55,1.11,.92,1.02);b(room,'oak',x,2.48,-5.79,1.11,1.1,.63);
 b(room,'brass',x+.41,.79,-5.025,.015,.17,.035);if(i){b(room,'ink',x-.565,.51,-5.035,.012,.9,.012);b(room,'ink',x-.565,2.48,-5.47,.012,1.08,.012)}}b(room,'stone',-6,.999,-5.53,7.1,.12,1.23);
 b(room,'lamp',-6,1.91,-5.52,6.7,.024,.035);b(room,'ink',-7.3,1.067,-5.5,1.04,.022,.55);b(room,'brass',-7.3,1.29,-5.87,.042,.5,.044);b(room,'brass',-7.3,1.54,-5.76,.041,.049,.24);
 b(room,'oak',-5.75,.52,-2,4.9,1,1.22);b(room,'stone',-5.75,1.075,-2,5.13,.07,1.5);b(room,'stone',-5.75,1.03,-2,5.09,.03,1.46);for(const x of [-8.3,-3.2])b(room,'stone',x,.53,-2,.07,1.06,1.5);
 for(let x of [-7.3,-5.75,-4.2]){cyl(room,'darkwood',x,.71,-.9,.55,.12,.55);cyl(room,'brass',x,.37,-.9,.09,.65,.09);cyl(room,'metal',x,.08,-.9,.42,.04,.42)}
 // Integrated ovens, tiled backsplash and a ribbed island face catch direct light.
 b(room,'metal',-8.88,1.52,-5.73,.91,1.05,.56);for(let y of [1.24,1.76]){b(room,'ink',-8.88,y,-5.428,.78,.42,.028);b(room,'brass',-8.88,y+.12,-5.398,.62,.032,.035)}
 b(room,'stone',-5.97,1.45,-6.054,6.88,.86,.06);for(let i=0;i<45;i++){b(room,'darkwood',-8.12+i*.107,.54,-1.371,.021,.85,.025)}
 for(let x of [1.8,3.0]){cyl(room,'brass',x,2.90,2.0,.026,.69,.026);ell(room,'ivory',x,2.41,2.0,.47,.36,.47);cyl(room,'brass',x,2.6,2.0,.12,.08,.12)}
 for(let i=0;i<8;i++){let z=-4.4+i*1.22;b(room,'trim',-9.79,1.6,z,.04,3.08,.027)}
 function sofa(x,z){soft(room,'darkwood',x,.105,z+.02,3.16,.1,.92,{r:.012,tex:.6});soft(room,linenM,x,.25,z,3.3,.2,1.04,{r:.05});
  for(const s of [-1,1])soft(room,linenM,x+s*1.54,.41,z,.22,.56,1.04,{r:.09});soft(room,linenM,x,.52,z-.43,2.86,.6,.18,{r:.07});
  for(const i of [-1,0,1]){soft(room,linenM,x+i*.953,.43,z+.07,.953,.17,.84,{r:.065,crown:.04,sag:.024,bulge:.018});soft(room,linenM,x+i*.953,.72,z-.3,.945,.5,.2,{r:.085,rx:-.17,bulge:.035});
   line(room,V(x+i*.953-.43,.493,z+.485),V(x+i*.953+.43,.493,z+.485),.005,'seam')}
  for(const s of [-1,1])soft(room,linenClay,x+s*1.08,.66,z-.12,.46,.42,.13,{r:.06,ry:-s*.22,rx:-.22})}
 soft(room,rugM,-2.2,.066,3.4,4.4,.022,3.0,{r:.008,tex:.5});sofa(-2.6,2.30);contact(room,-2.6,.079,2.32,4.5,2.0,.95);contact(room,-2.4,.079,3.92,1.6,1.05,.5);contact(room,-5.3,.058,4.5,1.25,1.2,.38,1.77);
 soft(room,travM,-2.4,.225,3.92,1.3,.34,.75,{r:.02,tex:.6});
 soft(room,'ink',-2.78,.412,3.82,.33,.035,.25,{r:.004,ry:.12});soft(room,'ivory',-2.77,.444,3.82,.28,.03,.21,{r:.004,ry:-.06});
 ell(room,'clay',-2.12,.43,4.02,.3,.09,.3);cyl(room,'ivory',-1.98,.51,3.74,.11,.24,.11);
 for(const [dx,dz,hh] of [[.05,.02,.42],[-.06,.03,.36],[.02,-.07,.48]])line(room,V(-1.98,.6,3.74),V(-1.98+dx*2.4,.6+hh,3.74+dz*2.4),.004,'stem');
 // a lounge chair turned to the table, and a floor lamp with a linen drum shade beside it
 {const ch=new T.Group();room.add(ch);ch.position.set(-5.3,.055,4.5);ch.rotation.y=1.77;
  for(const sx of [-1,1])for(const sz of [-1,1])soft(ch,'oak',sx*.33,.17,sz*.3,.045,.34,.045,{r:.012,tex:.4});
  for(const sx of [-1,1])soft(ch,'oak',sx*.36,.46,0,.05,.04,.72,{r:.015,tex:.4});soft(ch,'oak',0,.27,0,.66,.05,.66,{r:.012,tex:.4});
  soft(ch,linenM,0,.37,.04,.64,.15,.6,{r:.055,crown:.025});soft(ch,linenM,0,.66,-.27,.62,.5,.15,{r:.07,rx:-.2})}
 cyl(room,'darkwood',-4.75,.07,5.15,.34,.03,.34);cyl(room,'brass',-4.75,.84,5.15,.025,1.52,.025);
 {const sh=new T.Mesh(new T.CylinderGeometry(.2,.23,.3,40,1,true),shadeM);sh.position.set(-4.75,1.6,5.15);room.add(sh)}
 function plant(x,z,h,par=room){cyl(par,'stone',x,.36,z,.66,.67,.66);cyl(par,'stem',x,h*.48,z,.055,h*.82,.055);
 for(let j=0;j<24;j++){let a=j*2.39,r=.2+random()*.4;part(par,'leaf','leaf',x+Math.sin(a)*r,h*(.48+random()*.47),z+Math.cos(a)*r,.21,.12,.54,.45,a)}}
 plant(-8.7,4.7,2.3);
 for(let i=0;i<15;i++){const x=-6.7+.12*i; b(room,i%3===0?'brass':'oak',x,1.31,-5.85,.074,.42,.26,0,0,i===14?-.19:0)}
 for(let x of [-6.3,-5.8]){cyl(room,'ivory',x,1.24,-2,.19,.28,.19);cyl(room,'darkwood',x,1.388,-2,.148,.013,.148)}
 for(let i=0;i<9;i++){const a=i*2.4;ell(room,i%3?'clay':'brass',-4.18+Math.cos(a)*.19,1.22+random()*.06,-2+Math.sin(a)*.19,.14,.13,.14)}
 for(let i=0;i<3;i++){const z=-5.28+i*.16;b(room,'ivory',-4.45,1.16+i*.025,z,.37,.035,.31)}plant(3.2,-4.8,2.0);
 // Dining nook and floor lamp.
 const dine=new T.Group();dine.userData.lit=true;room.add(dine);dine.position.set(1.05,0,4.65);
 b(dine,'oak',1.35,.86,-2.65,2.65,.11,1.18);for(let x of [.27,2.43])b(dine,'darkwood',x,.45,-2.65,.13,.78,.89);
 for(let x of [.48,1.4,2.32])for(let k of [-1,1]){let z=-2.65+k*.87;b(dine,'cushion',x,.5,z,.57,.13,.52);b(dine,'oak',x,.71,z+k*.23,.57,.4,.065);for(let sx of [-1,1])for(let sz of [-1,1])b(dine,'darkwood',x+.22*sx,.27,z+.19*sz,.05,.48,.05)}
  b(room,'oak',8.02,.29,.03,2.78,.47,2.45);b(room,'ivory',8.02,.59,.03,2.76,.25,2.43);b(room,'fabric',8.02,.736,.5,2.78,.09,1.48);b(room,'oak',8.02,.93,-1.21,3.02,1.5,.17);
 for(let x of [7.34,8.67])ell(room,'ivory',x,.81,-.74,1.13,.22,.52);for(let x of [6.11,9.33]){b(room,'oak',x,.38,-.84,.59,.68,.6);ell(room,'lamp',x,.91,-.84,.4,.34,.4)}
 b(room,'stone',8.1,.49,-5.48,2.6,.9,.96);ell(room,'ivory',8.12,1,-5.48,1.09,.18,.64);b(room,'brass',8.13,1.19,-5.85,.045,.45,.045);b(room,'trim',8.12,1.92,-6.03,1.56,1.48,.07);b(room,'glass',8.12,1.92,-5.977,1.45,1.37,.04);
 for(let i=0;i<3;i++)b(room,'ivory',7.12,1+.07*i,-5.48,.46,.065,.37);
 b(room,'stone',0,.03,6.24,8.3,.07,.42);b(room,'slab',0,.012,6.75,8.3,.03,.62);
 for(const x of [-4.1,-2.1,2.1,4.1])b(room,'metal',x,1.62,6.24,.075,3.22,.11);
 b(room,'metal',0,3.2,6.24,8.3,.09,.13);b(room,'metal',0,.075,6.18,8.3,.022,.035);b(room,'metal',0,.075,6.3,8.3,.022,.035);
 for(const x of [-3.1,3.1])b(room,'glassPane',x,1.62,6.26,1.92,3.1,.025);
 b(room,'ink',0,3.28,6.02,8.4,.03,.2);for(const x of [-3.6,3.6])b(room,'ivory',x,1.62,6.0,.6,3.12,.12);
 // The duplex features a dedicated reading wall, a long stone table and a private reading terrace.
 const shelves=new T.Group();interiorPent.add(shelves);shelves.rotation.y=Math.PI/2;shelves.position.set(-3.47,0,-1.5);
 for(let i=0;i<5;i++){let x=-4.1+i*1.7;b(shelves,'darkwood',x,1.7,-6,1.66,3.03,.22);
 for(let row=0;row<4;row++){b(shelves,'brass',x,.47+row*.62,-5.74,1.68,.05,.45);
 let bx=x-.74;const yb=.51+row*.62,pal=['book','plaster','ink','clay','darkwood','ivory'];
 while(bx<x+.7){const kind=random();
  if(kind<.12){bx+=.18+random()*.12;continue}
  if(kind<.22){for(let k=0;k<3+Math.floor(random()*3);k++)b(shelves,pal[k%6],bx+.14,yb+.025+k*.045,-5.64,.28-random()*.05,.04,.2);bx+=.34;continue}
  if(kind<.27){cyl(shelves,'clay',bx+.08,yb+.11,-5.66,.13,.22,.13);bx+=.2;continue}
  const n=2+Math.floor(random()*5),c=pal[Math.floor(random()*6)];for(let k=0;k<n&&bx<x+.7;k++){const ht=.2+random()*.2,w=.03+random()*.035;b(shelves,k%3?c:pal[(k+row)%6],bx+w/2,yb+ht/2,-5.64+random()*.04,w,ht,.19+random()*.05);bx+=w+.004}
  if(random()<.35){b(shelves,'book',bx+.04,yb+.13,-5.64,.03,.27,.21,0,0,-.22);bx+=.09}bx+=.03}}}
 // reading corner: an upholstered chair turned into the room, a side table and a floor lamp with its own light
 const chair=new T.Group();interiorPent.add(chair);chair.position.set(-8.15,0,1.95);chair.rotation.y=-Math.PI/2-.35;
 b(chair,'darkwood',0,.12,0,.86,.14,.82);b(chair,'fabric',0,.36,.03,.84,.28,.78);b(chair,'fabric',0,.75,-.34,.84,.62,.2,.12);for(const s of [-1,1])b(chair,'fabric',s*.38,.56,.02,.14,.34,.76);b(chair,'cushion',0,.6,-.18,.42,.34,.12,.25);
 cyl(interiorPent,'darkwood',-8.7,.3,.95,.48,.6,.48);ell(interiorPent,'clay',-8.7,.68,.95,.16,.18,.16);
 cyl(interiorPent,'brass',-8.95,.8,2.75,.035,1.6,.035);cyl(interiorPent,'darkwood',-8.95,.03,2.75,.4,.05,.4);ell(interiorPent,'lamp',-8.95,1.62,2.75,.44,.3,.44);
 plant(-6.8,6.95,1.8,interiorPent);plant(6.8,6.95,1.8,interiorPent);
 furniture.push([-2.6,2.3,3.3,1.34],[-2.4,3.92,1.3,.75],[-5.3,4.5,.95,.95],[-4.75,5.15,.4,.4],[-5.75,-2,5.05,1.52],[2.4,2.0,2.7,1.45],[8,.05,2.8,2.5]);
}
const v3=arr=>V(...arr);function pose(p,look){return{p,q:new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(p,look,V(0,1,0)))}}
function camPose(){return{p:camera.position.clone(),q:camera.quaternion.clone()}}
const shift=(arr,f)=>v3(arr).add(V(0,fy(f),0));
// the two view cameras look at the same landmark: seated level from the sofa, and from the terrace tipped down enough to keep the
// rail and the balcony's return in the frame
function roomPose(name,f=selected){const [a,b]=name==='Great Room'&&phone.matches?greatPhone:viewpoints[name],p=shift(a,f);if(b)return pose(p,shift(b,f));
 const t=LANDMARK.clone().setY(p.y+(name==='Terrace view'?-.2*p.distanceTo(LANDMARK):-.02*p.distanceTo(LANDMARK)));return pose(p,t)}
function overview(){const asp=stage.clientWidth/stage.clientHeight;return pose(V(36,44,asp<1.2?117:110),V(0,46,0))}
function approach(f){let y=fy(f);return [
 closer(f),
 pose(V(3.3,y+1.98,16.2),V(.3,y+1.59,3)),
 pose(V(.76,y+1.6,7.8),V(-.05,y+1.38,1)),pose(V(.8,y+1.6,5.75),V(.1,y+1.4,-2)),roomPose('Great Room',f)]}
function apply(p){camera.position.copy(p.p);camera.quaternion.copy(p.q);camera.updateMatrixWorld()}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const easeOut=x=>1-(1-x)**3;
function startTour(nodes,duration,done,ease=smo,label=''){
 let pts=[camPose(),...nodes]; // Multiple waypoints preserve the window approach and interior circulation.
 let lens=[],total=0;for(let i=1;i<pts.length;i++){let d=pts[i].p.distanceTo(pts[i-1].p);lens.push(Math.sqrt(d+.5));total+=lens.at(-1)}
 tour={pts,lens,total,duration,done,ease,label,elapsed:0,curve:!inside&&pts.length>2?new T.CatmullRomCurve3(pts.map(node=>node.p)):null};paused=false;if(reduced.matches){apply(nodes.at(-1));tour=null;done();syncLook()}ui();drawSoon()}
function tickTour(dt){if(!tour||paused)return;let t=tour;t.elapsed+=dt;
 let u=t.ease(clamp(t.elapsed/t.duration,0,1))*t.total,k=0;while(k<t.lens.length-1&&u>t.lens[k]){u-=t.lens[k];k++}
 t.k=k;const f=clamp(u/t.lens[k],0,1),a=t.pts[k],bb=t.pts[k+1];
 // The path is interpolated in world units; position and rotation share the same camera.
 if(t.curve)t.curve.getPoint((k+f)/(t.pts.length-1),camera.position);else camera.position.lerpVectors(a.p,bb.p,f);camera.quaternion.slerpQuaternions(a.q,bb.q,smo(f));
 if(t.elapsed>=t.duration){apply(t.pts.at(-1));tour=null;t.done();syncLook();ui()}}
function walkNodes(name){const p=camera.position,y=fy(selected), ex=roomPose(name);let viable=Object.keys(paths).filter(k=>{let [x,z]=routePoints[k];let d=Math.hypot(x-p.x,z-p.z);for(let i=1;i<=Math.ceil(d/.22);i++){let t=i/Math.ceil(d/.22);if(!walkable(p.x+(x-p.x)*t,p.z+(z-p.z)*t))return false}return true});
 let start=(viable.length?viable:Object.keys(paths)).sort((a,b)=>{let dist=k=>Math.hypot(p.x-routePoints[k][0],p.z-routePoints[k][1]);return dist(a)-dist(b)})[0];
 let pts=pathTo(start,routeEnd[name]).map(k=>V(routePoints[k][0],y+1.59,routePoints[k][1]));pts=pts.filter((v,i)=>v.distanceTo(i?pts[i-1]:p)>.3);
 return [...pts.map((q,i)=>{let nxt=pts[i+1]||ex.p;return q.distanceTo(nxt)>.08?pose(q,nxt):{p:q,q:ex.q.clone()}}),ex]}
function walkable(x,z){return x>-9.55&&x<9.55&&z>-5.89&&z<7.16&&!(z>6.14&&Math.abs(x)>4)&&![...walls,...furniture].some(([a,b,w,d])=>Math.abs(x-a)<w/2+.15&&Math.abs(z-b)<d/2+.15)}
function planToggle(){
 if(!ready||tour)return;
 if(!inside){detailMode=!detailMode;startTour([detailMode?approach(selected)[0]:overview()],1.25,()=>ui());return}
 if(!planMode){planRestore=camPose();gallery.add(room);room.children.filter(o=>o.material===mat.ceiling).forEach(o=>o.visible=false);planMode=true;const a=camera.aspect,dy=a<1.25?24:19;apply(pose(V(1,fy(selected)+dy,14),V(0,fy(selected),0)))}
 else{scene.add(room);room.children.filter(o=>o.material===mat.ceiling).forEach(o=>o.visible=true);planMode=false;apply(planRestore);syncLook()}
 ui();drawSoon()}
function drawSoon(){if(!raf)raf=requestAnimationFrame(frame)}
function frame(now){raf=0;let dt=prev?Math.min((now-prev)/1000,.18):0;prev=now;if(!ready)return;tickTour(dt);const more=live(dt)|pulse(dt)|fading(dt);renderer.render(planMode?gallery:scene,camera);if((tour&&!paused)||more||(!dt&&inside&&(keys.size||walkTarget||look.vy||look.vp)))drawSoon();else prev=0}
function resize(){if(!ready)return;const w=$('stage').clientWidth,h=$('stage').clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w/h<1.3?53:49;camera.updateProjectionMatrix();if(shotName&&inside)applyShot();if(!tour&&!inside&&!html.classList.contains('w-handoff'))apply(detailMode?approach(selected)[0]:overview());renderer.render(scene,camera);drawSoon()}
function shadow(x,z,w,d){const m=new T.Mesh(new T.PlaneGeometry(w,d),mat.ao);m.rotation.x=-Math.PI/2;m.position.set(x,.095,z);room.add(m)}

// ---- Aurelle: the project's floors, routing and controls ------------------------------------------------------------------
const PROJECT='/explorer/aurelle/property.json',TOWER='/explorer/tower/',EXPLORER='/explorer/';
const phone=matchMedia('(max-width: 760px)');
const params=new URLSearchParams(location.search);
let P=null,levels=new Map(),facts='';
const plan=lv=>levels.get(lv)?.plan;
const typeOf=lv=>P?.types?.[plan(lv)];
const residence=lv=>!!plan(lv);
// the residences the walkthrough can enter: the Quay floors and the penthouse (entered on its lower level); the others open the
// existing photo residence
const walks=lv=>plan(lv)==='A'||plan(lv)==='P';
const level=lv=>plan(lv)==='P'?23:lv;
const unitId=lv=>String(level(lv));
const towerHref=(lv=selected)=>`${TOWER}?sel=${unitId(lv)}`;
const roomHref=(lv=selected)=>`${EXPLORER}?p=aurelle&from=tour#/u/${unitId(lv)}/living`;
const price=n=>n>=1e6?`$${(n/1e6).toFixed(2).replace(/\.?0+$/,'')}M`:`$${Math.round(n/1e3)}K`;
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
const status=L=>L.status==='available'?(L.price!=null?price(L.price):'Price on request'):L.status==='reserved'?'Reserved':'Sold';
function title(f){const t=typeOf(f);return plan(f)==='P'?t.name:t?.name??''}
function floorText(f){return plan(f)==='P'?'Floors 23–24':'Floor '+f}
// the walkthrough's places, named as the project names its rooms where it has them
const ROOM_ID={'Great Room':'living',Kitchen:'kitchen',Bedroom:'primary',Bath:'bath',Library:'library'};
let shown=12;
const label=name=>typeOf(shown)?.rooms?.find(r=>r.id===ROOM_ID[name])?.name??name;
const places=['Great Room','Kitchen','Bedroom','Bath','Sofa view','Terrace view','Library'];
const viewpoints={
 'Great Room':[[2.6,1.58,5.55],[-3.2,.82,-3.4]],
 Kitchen:[[-3.56,1.61,.2],[-6.85,1.23,-4.77]],
 Bedroom:[[5.68,1.55,2.54],[8,.95,-.25]],
 Bath:[[6.35,1.57,-3.65],[8.14,1.35,-5.55]],
 // seated on the sofa, and standing at the terrace rail: the rail crosses the two sightlines at different heights
 'Sofa view':[[-2.4,1.13,2.45],null],
 'Terrace view':[[.9,1.62,6.4],null],
 // the penthouse's reading wall seen whole, across the room (the package stood at arm's length from it)
 Library:[[-5.0,1.55,1.3],[-9.4,1.4,.8]]};
// a phone opens the Great Room from behind the sofa: its arm and the table in front, the glass wall and the bay beyond, the dining
// table out of the sightline, and the camera tipped a little down so the ceiling takes less of a tall frame
const greatPhone=[[.55,1.45,.15],[-2.2,.8,6.3]];
const routePoints={hall:[.65,3.70],door:[5.68,3.57],pass:[6.06,-1.83],lounge:[.72,.34],kitchen:[-3.55,.26],bed:[5.68,2.54],bath:[6.35,-3.65],view:[.32,6.86],lib:[-7.9,.66],sofa:[-.55,1.9]};
const paths={hall:['door','lounge','view','sofa'],door:['hall','bed'],bed:['door','pass'],pass:['bed','bath'],bath:['pass'],view:['hall'],kitchen:['lounge','lib'],lounge:['hall','kitchen','sofa'],lib:['kitchen'],sofa:['hall','lounge']};
const routeEnd={'Great Room':'hall',Kitchen:'kitchen',Bedroom:'bed',Bath:'bath','Sofa view':'sofa','Terrace view':'view',Library:'lib'};
function pathTo(start,end){let queue=[[start]],seen=new Set([start]);while(queue.length){let p=queue.shift(),n=p.at(-1);if(n===end)return p;for(let v of paths[n])if(!seen.has(v)){seen.add(v);queue.push([...p,v])}}return[]}
// Closer view: a handful of floors either side of the chosen one, the chosen balcony clear of the panel below (a phone stands
// further back so the curved slab keeps its full width)
function closer(f){const y=fy(f),a=camera.aspect||1;return a<1?pose(V(13,y+3.2,50),V(0,y+1.2,3)):pose(V(14,y+4.3,39),V(0,y+1.65,3))}
let glazing;
function selectFloor(f){f=Number(f);if(!residence(f))return;if(plan(f)==='P')f=23;if(envelopes[selected])envelopes[selected].visible=true;selected=f;
 if(ready){const w=walks(f);sunLight.position.set(SUN.x*30,fy(f)+SUN.y*30,SUN.z*30);sunLight.target.position.set(0,fy(f),0);sunLight.target.updateMatrixWorld();renderer.shadowMap.needsUpdate=true;envelopes[f].visible=!w;room.visible=w;room.position.y=fy(f);interiorPent.visible=f===23}
 hover=0;$('floor').value=String(f);ui();drawSoon()}
function setUrl(lv,at){try{const u=new URL(location.href);u.searchParams.set('unit',unitId(lv));u.searchParams.delete('enter');if(at)u.searchParams.set('at',at);else u.searchParams.delete('at');history.replaceState(null,'',u.href)}catch{}}
// The hand-over from the tower page (walk-enter, written by tower/enter.mjs): the photograph the visitor was looking at, where it
// sat on screen, and where Floor N's band sat in it. index.html paints that photograph over the page at the same place before
// anything else; here the camera is put where the 3D floor lands on that band, and the photograph dissolves while the camera is
// already moving, so the page change and the move from picture to model read as one shot. The return ends on the same pose and
// dissolves back into the same photograph before the tower page opens on it.
const handoff=window.__walkEnter??null;
function matchedPose(f){const w=handoff;if(!w)return null;const sr=stage.getBoundingClientRect(),[bl,bt,bw,bh]=w.b;
 const u=bl+bw/2-sr.left,v=bt+bh/2-sr.top,k=bw/22.6,h=sr.height,W=sr.width,d=clamp(h/(2*Math.tan(camera.fov*Math.PI/360)*k),18,320),yb=fy(f)+1.65;
 const P0=V((W/2-u)/k,yb-(h/2-v)/k,7+d);return pose(P0,P0.clone().add(V(0,0,-1)))}
const html=document.documentElement;
// the dissolve runs on the scene's own frame clock (not a CSS transition), so picture and camera stay in step on a slow device
let fade=null;
function photoOut(mid){if(!html.classList.contains('w-handoff')){mid?.();return}fade={a:1,b:0,t:0,d:.85,mid,at:.15,done:()=>html.classList.remove('w-handoff')};drawSoon()}
function photoIn(done){if(!handoff||reduced.matches)return done();html.style.setProperty('--we-o','0');html.classList.add('w-handoff');fade={a:0,b:1,t:0,d:.45,done};drawSoon()}
function fading(dt){if(!fade)return false;const f=fade;f.t+=dt;if(f.mid&&f.t>=f.at){const m=f.mid;f.mid=null;m()}const x=clamp(f.t/f.d,0,1);html.style.setProperty('--we-o',String(f.a+(f.b-f.a)*x*x*(3-2*x)));if(x<1)return true;fade=null;f.done?.();return false}
function enter(f,from){if(!ready||tour||inside)return;selectFloor(f);if(!walks(selected)){location.href=roomHref();return}current='Great Room';
 const nodes=from?approach(selected).slice(1):detailMode?approach(selected).slice(1):approach(selected);
 startTour(nodes,from?5.2:detailMode?3.2:4.4,()=>{inside=true;current='Great Room';shown=selected;setUrl(selected,'room');$('live').textContent='Inside '+title(selected)+', the Great Room';ui()},smo,`Entering ${floorText(selected)} · ${title(selected)}`);if(tour)tour.kind='enter'}
// Back to tower: the same bay, the same way out; then the tower page, the floor still chosen
function leave(href){let back=false;try{const r=new URL(document.referrer);back=r.origin===location.origin&&r.pathname===new URL(href,location.href).pathname&&params.has('enter')&&unitId(shown)===params.get('unit')&&history.length>1}catch{}
 if(back){history.back();setTimeout(()=>location.replace(href),700)}else location.replace(href)}
function backToTower(e){e?.preventDefault();const href=towerHref(shown);if(!ready||reduced.matches||(!inside&&!tour)){leave(href);return}if(planMode)planToggle();
 const f=selected,m=handoff?.unit===unitId(f)?matchedPose(f):null,y=fy(f),out=approach(f);
 // from the middle of a move (paused or not): turn back from where the camera is, through the bay it was crossing
 let points;
 if(tour?.kind==='enter'){const t=tour;tour=null;paused=false;points=t.pts.slice(0,(t.k??0)+1).reverse();keys.clear();walkTarget=null;
  startTour(points,clamp(points.length*1.1,2.4,5),()=>{inside=false;photoIn(()=>leave(href))},smo,'Returning to the tower');return}
 if(tour){tour=null;paused=false;const p=camera.position,z=p.z;
  points=z>6.1&&Math.abs(p.y-(y+1.6))<1.2?[...out.slice(1,4).reverse().filter(n=>n.p.z>z+.25)]:[...walkNodes('Great Room'),...out.slice(1,4).reverse()]}
 else{const here=camera.position.distanceTo(roomPose('Great Room').p)<.6;points=[...(here?[]:walkNodes('Great Room')),...out.slice(1,4).reverse()]}
 points.push(m??out[0]);keys.clear();walkTarget=null;
 startTour(points,clamp(points.length*1.1,2.4,5),()=>{inside=false;photoIn(()=>leave(href))},smo,'Returning to the tower')}
function visitPent(){if(tour||!ready)return;if(planMode)planToggle();if(!inside){detailMode=true;enter(23);return}
 // out through the current bay, up the façade and in through the penthouse bay, settling in the library: one label all the way,
 // and the residence, room and controls change together on arrival
 const old=selected,here=camera.position.distanceTo(roomPose('Great Room').p)<.6,leave=[...(here?[]:walkNodes('Great Room')),...approach(old).slice(1,4).reverse()],L='Ascending to the Crown Penthouse';
 keys.clear();walkTarget=null;
 startTour(leave,2.4,()=>{selectFloor(23);const y=fy(23);startTour([...approach(23).slice(1,4),pose(V(-5.3,y+1.6,4.6),V(-8.5,y+1.4,1)),roomPose('Library',23)],4.2,()=>{current='Library';shown=23;setUrl(23,'room');$('live').textContent='The Crown Penthouse, the library';ui()},smo,L)},smo,L)}
function go(name){if(!inside||tour||!ready)return;if(planMode)planToggle();keys.clear();walkTarget=null;roomsOpen(false);if(phone.matches&&scrollY>0)scrollTo({top:0,behavior:reduced.matches?'auto':'smooth'});let nodes=walkNodes(name);startTour(nodes,clamp(nodes.length*.68,1.25,3.8),()=>{current=name;$('live').textContent=label(name);ui()},smo,'Walking to '+label(name))}
function renderFacts(f){const L=levels.get(f),t=typeOf(f);if(!L||!t)return'';const area=plan(f)==='P'?t.area:t.area;
 return `<div><dt>Bedrooms</dt><dd>${t.beds}</dd></div><div><dt>Interior</dt><dd>${Number(area).toLocaleString('en-US')} sq ft</dd></div><div><dt>${L.status==='available'?'Price':'Status'}</dt><dd>${L.status==='available'&&L.price!=null?money(L.price):status(L)}</dd></div>${L.view?`<div class="wide"><dt>View</dt><dd>${L.view}</dd></div>`:''}`}
function ui(){
 if(!P)return;const f=hover||selected,pen=shown===23,can=walks(selected),L=levels.get(inside?shown:selected),moving=!!tour;
 html.classList.toggle('w-inside',inside);
 $('kicker').textContent=inside?`${floorText(shown)} · ${title(shown)}`:floorText(f);
 $('title').textContent=inside?label(current):title(f);
 const fx=renderFacts(f);if(fx!==facts){$('facts').innerHTML=fx;facts=fx}
 $('facts').hidden=inside;$('picker').hidden=inside;$('floor').disabled=moving||!ready;$('up').disabled=$('down').disabled=moving||!ready;
 // one destination label while the camera moves (on the picture), no second sentence
 $('hint').hidden=moving;
 if(!moving)$('hint').textContent=!ready?$('hint').textContent:planMode?'Choose a room to walk there.':inside?(phone.matches?'Drag to look around. Tap the floor to walk there.':'Drag to look around. Click the floor to walk there, or hold W A S D.'):(phone.matches?'Tap a balcony or use the arrows to choose a floor. Tap it again to step inside.':'Point at a floor, scroll or use the arrows to choose one. Click its balcony to step inside.');
 const act=$('action');act.hidden=inside;act.disabled=moving||!ready&&can;act.textContent=can?(selected===23?'Enter the penthouse':'Enter the residence'):'Open the residence';
 $('detail').hidden=!ready||inside;$('detail').disabled=moving;$('detail').textContent=detailMode?'Whole tower':'Closer view';
 $('cut').disabled=moving;$('cut').textContent=planMode?'Eye level':'Cutaway';
 $('pent').hidden=(inside?pen:selected===23)||!ready;$('pent').disabled=moving;
 $('bar').hidden=!inside;$('view').hidden=!inside;$('nav').hidden=!inside;$('walk').toggleAttribute('inert',moving||planMode);
 const sold=!L||L.status==='sold';$('inquire').hidden=inside||sold;$('inquire2').hidden=sold;
 $('inquire').href=`${TOWER}?sel=${unitId(selected)}&inquire=${unitId(selected)}#inquiry`;
 $('back').href=towerHref(inside?shown:selected);
 for(const b of $('places').children){b.hidden=b.dataset.room==='Library'&&!pen;b.disabled=moving;b.textContent=label(b.dataset.room);b.setAttribute('aria-pressed',String(inside&&b.dataset.room===current))}
 $('pause').hidden=!moving||reduced.matches;$('pause').textContent=paused?'Resume':'Pause';
 $('badge').textContent=moving?(paused?'Paused · ':'')+(tour.label||'Moving'):planMode?'Cutaway · concept layout':inside?(/view$/.test(current)?'Illustrative view · not verified':pen?'Concept view · penthouse features illustrative':'Concept view · illustrative layout'):'Concept view';
 if(glazing){glazing.visible=!inside&&!moving&&ready;glazing.position.y=fy(f);glazing.material.opacity=hover&&hover!==selected?.35:.6+.4*glow}
 $('gl').classList.toggle('picking',!inside&&!!hover)}
// Rooms: a compact list on a phone (opened from the bar), always shown beside the scene on a desktop
function roomsOpen(on){const refocus=!on&&phone.matches&&$('nav').contains(document.activeElement);$('rooms').setAttribute('aria-expanded',String(!!on));$('nav').classList.toggle('open',!!on);if(refocus)$('rooms').focus({preventScroll:true})}
// Inquire: the shared inquiry form, over the scene, with the residence the visitor is looking at chosen; closing it leaves the
// camera where it was
let iqForm=null;
async function inquire(e){e?.preventDefault();const id=unitId(inside?shown:selected);
 if(!iqForm){const {renderInquiry,mountInquiry}=await import('/shared/inquiry.mjs');
  const topics=P.floors.filter(L=>L.plan&&L.status!=='sold').sort((a,b)=>b.level-a.level).map(L=>({value:String(L.level),label:`Floor ${L.level} · ${L.name??P.types[L.plan].name} · ${status(L)}`}));
  $('iqbody').innerHTML=renderInquiry({id:'w-iq',site:P.booking?.site??P.property.id,endpoint:`${(P.booking?.kit??'').replace(/\/$/,'')}/api/lead`,topics,topicLabel:'Residence',contact:P.property.contact?.email??P.property.contact?.phone??'',copy:P.site?.inquiryCopy??{}});
  iqForm=$('w-iq');mountInquiry(iqForm,{copy:P.site?.inquiryCopy??{}})}
 const sel=iqForm.querySelector('select[name="topic"]');if(sel&&[...sel.options].some(o=>o.value===id))sel.value=id;
 const L=levels.get(Number(id));$('iqtitle').textContent=`Ask about ${floorText(Number(id))}, ${L?.name??title(Number(id))}`;
 keys.clear();$('iqdlg').showModal();iqForm.elements.name?.focus()}
function levelAt(ev){if(tour||inside||!ready)return 0;const r=$('gl').getBoundingClientRect();ray.setFromCamera(new T.Vector2((ev.clientX-r.left)/r.width*2-1,1-(ev.clientY-r.top)/r.height*2),camera);const hit=ray.intersectObjects(floors.filter(Boolean),false)[0];const f=hit?floors.indexOf(hit.object):0;return residence(f)?(plan(f)==='P'?23:f):0}
function frameCloser(d=.55){glow=1;if(detailMode&&!inside)startTour([closer(selected)],d,()=>ui(),easeOut,floorText(selected));else drawSoon()}
let glow=0;
function pulse(dt){if(glow<=0)return false;glow=Math.max(0,glow-dt*2.6);if(glazing&&glazing.visible)glazing.material.opacity=.6+.4*glow*glow;return glow>0}
// the next residence up or down the tower (the picker's order), for the step buttons, the wheel and the arrow keys
function stepFloor(dir){if(!ready||tour||inside)return;const list=[...$('floor').options].map(o=>Number(o.value)),i=list.indexOf(selected),n=list[clamp(i+dir,0,list.length-1)];
 if(n===selected)return;selectFloor(n);frameCloser();$('live').textContent=`${floorText(n)}, ${title(n)}, ${status(levels.get(n))}`}
// ---- inside: a damped look with a little momentum, continuous walking (held keys or buttons), and tap the floor to walk there
const look={yaw:0,pitch:0,ty:0,tp:0,vy:0,vp:0},keys=new Set(),vel=V();let walkTarget=null,dragging=false,marker;
function syncLook(){const e=new T.Euler().setFromQuaternion(camera.quaternion,'YXZ');look.yaw=look.ty=e.y;look.pitch=look.tp=e.x;look.vy=look.vp=0;vel.set(0,0,0)}
function live(dt){if(!inside||tour||planMode||!ready||!dt)return false;let busy=false;
 if(!dragging){look.ty+=look.vy*dt;look.tp+=look.vp*dt;const k=Math.exp(-dt*4.5);look.vy*=k;look.vp*=k;if(Math.abs(look.vy)+Math.abs(look.vp)>.003)busy=true;else look.vy=look.vp=0}
 const turn=(keys.has('left')?1:0)-(keys.has('right')?1:0);if(turn){look.ty+=turn*1.45*dt;busy=true}
 look.tp=clamp(look.tp,-.95,.95);const a=1-Math.exp(-dt*16);look.yaw+=(look.ty-look.yaw)*a;look.pitch+=(look.tp-look.pitch)*a;
 if(Math.abs(look.ty-look.yaw)+Math.abs(look.tp-look.pitch)>1e-4)busy=true;
 camera.quaternion.setFromEuler(new T.Euler(look.pitch,look.yaw,0,'YXZ'));
 const fwd=(keys.has('ahead')?1:0)-(keys.has('back')?1:0),side=(keys.has('sr')?1:0)-(keys.has('sl')?1:0),want=V();
 if(fwd||side){walkTarget=null;want.addScaledVector(V(-Math.sin(look.yaw),0,-Math.cos(look.yaw)),fwd).addScaledVector(V(Math.cos(look.yaw),0,-Math.sin(look.yaw)),side).normalize().multiplyScalar(1.5)}
 else if(walkTarget){const d=V(walkTarget.x-camera.position.x,0,walkTarget.z-camera.position.z),L=d.length();if(L<.05)walkTarget=null;else want.copy(d).multiplyScalar(Math.min(1.7,L*2.4)/L)}
 vel.lerp(want,1-Math.exp(-dt*8));
 if(vel.lengthSq()>1e-4){const p=camera.position,nx=p.x+vel.x*dt,nz=p.z+vel.z*dt;
  if(walkable(nx,nz)){p.x=nx;p.z=nz}else if(walkable(nx,p.z)){p.x=nx;vel.z=0}else if(walkable(p.x,nz)){p.z=nz;vel.x=0}else{vel.set(0,0,0);walkTarget=null}busy=true}
 else vel.set(0,0,0);
 if(marker){marker.visible=!!walkTarget||marker.userData.hover;if(walkTarget)marker.position.set(walkTarget.x,room.position.y+.07,walkTarget.z)}
 camera.updateMatrixWorld();return busy}
const floorPlane=new T.Plane(V(0,1,0),0),hit=V();
function floorAt(ev){const r=$('gl').getBoundingClientRect();ray.setFromCamera(new T.Vector2((ev.clientX-r.left)/r.width*2-1,1-(ev.clientY-r.top)/r.height*2),camera);floorPlane.constant=-(room.position.y+.06);
 if(!ray.ray.intersectPlane(floorPlane,hit))return null;if(hit.distanceTo(camera.position)>14||!walkable(hit.x,hit.z))return null;return hit.clone()}
// the pick target is the floor's own curved slab, extruded through one storey: the balcony and its bay, not a box
function bayGeometry(){const pts=[],N=96;for(let i=0;i<N;i++){let t=i*2*Math.PI/N,c=Math.cos(t),s=Math.sin(t),x=11.3*Math.sign(c)*Math.pow(Math.abs(c),.54),z=7.65*Math.sign(s)*Math.pow(Math.abs(s),.52);z+=.75*Math.sin(x*.33+.8)*Math.abs(s)**2;pts.push(new T.Vector2(x,-z))}
 const g=new T.ExtrudeGeometry(new T.Shape(pts),{depth:floorPitch-.05,bevelEnabled:false});g.rotateX(-Math.PI/2);return g}
// Stills (?shot=<name>): one settled camera of this same scene, full window, the controls hidden and the illustrative label kept.
// Cameras stand level (straight verticals); a lens shift frames more floor than ceiling. p and t are floor-relative; fov is the
// visible frame's vertical angle in degrees; shift moves the frame down by that share of its height. cam=x,y,z,tx,tz tries one.
const SHOTS={great:{p:[-7.4,1.15,1.0],t:[1.5,6.5],fov:38,shift:.16},phone:{p:[-6.9,1.2,1.4],t:[-.4,6.4],fov:60,shift:.12}};
const shotName=params.get('shot');
function shotSpec(){const c=params.get('cam')?.split(',').map(Number);const s={...(SHOTS[shotName]??SHOTS.great)};
 if(c?.length===5&&c.every(Number.isFinite)){s.p=c.slice(0,3);s.t=c.slice(3)}for(const k of ['fov','shift']){const v=Number(params.get(k));if(params.has(k)&&Number.isFinite(v))s[k]=v}return s}
function applyShot(){const s=shotSpec(),w=stage.clientWidth,h=stage.clientHeight,p=shift(s.p,selected),t=V(s.t[0],p.y,s.t[1]);
 apply(pose(p,t));camera.aspect=w/h;const k=1+2*Math.abs(s.shift||0);camera.fov=2*Math.atan(Math.tan(s.fov*Math.PI/360)*k)*180/Math.PI;
 camera.clearViewOffset();if(s.shift){const H=h*k;camera.setViewOffset(w,H,0,s.shift>0?H-h:0,w,h)}camera.updateProjectionMatrix()}
function runShot(){html.classList.add('w-shot');$('badge').textContent='Illustrative view · not verified';renderer.setPixelRatio(Number(params.get('ss'))||1);
 sunLight.shadow.mapSize.set(4096,4096);sunLight.shadow.map?.dispose();sunLight.shadow.map=null;
 requestAnimationFrame(()=>{resize();applyShot();renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);renderer.render(scene,camera);html.dataset.shot='done'})}
function fallback(err){if(err)console.warn(err);ready=false;fade=null;html.classList.remove('w-handoff');html.style.removeProperty('--we-o');const t=typeOf(selected)??P?.types?.A,r=t?.rooms?.find(x=>x.id==='living');
 $('gl').hidden=true;if(r?.image){const im=document.createElement('img');im.className='w-photo';im.src='/explorer/aurelle/'+(r.small??r.image);im.alt=r.alt??'';stage.prepend(im)}
 $('badge').textContent='Room photograph · concept image';$('hint').textContent='This browser can’t show the 3D walkthrough, so here is the Great Room. Open the residence for its rooms and plan.';
 for(const id of ['detail','pent','walk','nav'])$(id).hidden=true;const act=$('action');act.disabled=false;act.textContent='Open the residence';act.onclick=()=>location.href=roomHref()}
async function init(){
 P=await fetch(PROJECT).then(r=>r.json());levels=new Map(P.floors.map(f=>[f.level,f]));
 const want=Number(params.get('unit'))||12;selected=shown=residence(want)?(plan(want)==='P'?23:want):12;
 for(const L of P.floors){if(!L.plan||L.level===24)continue;$('floor').add(new Option(`${floorText(L.level)} · ${status(L)}`,String(L.level)))}
 $('floor').value=String(selected);
 for(const name of places){const b=document.createElement('button');b.type='button';b.dataset.room=name;b.onclick=()=>go(name);$('places').append(b)}
 if(!phone.matches)$('view').open=true;
 ui();
 try{const probe=document.createElement('canvas');if(!probe.getContext('webgl2'))throw new Error('WebGL 2 unavailable');
 renderer=new T.WebGLRenderer({canvas:$('gl'),antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 const src=await new T.TextureLoader().loadAsync('media/facade.jpg');const c=document.createElement('canvas');c.width=760;c.height=180;c.getContext('2d').drawImage(src.image,610,413,650,69,0,0,760,180);facTex=new T.CanvasTexture(c);facTex.colorSpace=T.SRGBColorSpace;src.dispose();
 const loadTex=async u=>{const t=await new T.TextureLoader().loadAsync(u);t.colorSpace=T.SRGBColorSpace;return t};
 const [woodMap,stoneMap,envMap]=await Promise.all([loadTex('media/wood_table_001-web.jpg'),loadTex('media/marble_01-web.jpg'),loadTex('media/scene-env-web.jpg')]);
 oak.map=woodMap;oak.color.set(0xd6b393);woodMap.wrapS=woodMap.wrapT=T.RepeatWrapping;woodMap.anisotropy=8;
 {const c=document.createElement('canvas'),im=woodMap.image;c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.filter='saturate(.62) brightness(1.18)';g.drawImage(im,0,0);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;mat.darkwood.map=t;mat.darkwood.color.set(0xf0e6dc);mat.darkwood.roughness=.55} // walnut: the same figure, cooler and less red
 stone.map=stoneMap;stone.color.set(0xe7d9c5);stone.roughness=.24;mat.brass.metalness=.85;mat.brass.roughness=.28;mat.metal.metalness=.6;mat.metal.roughness=.35;envMap.mapping=T.EquirectangularReflectionMapping;scene.environment=envMap;gallery.environment=envMap;
 const light=new T.HemisphereLight(0xfff7ee,0xa6afb3,.5);scene.add(light);const sun=new T.DirectionalLight(0xffe2be,4.4);scene.environmentIntensity=.72;
 // the glass wall as a broad soft source: faces turned to the bay read brighter than faces turned away, so forms model from the side
 const windowFill=new T.DirectionalLight(0xeef1f2,1.6);windowFill.position.set(.4,.35,1);room.add(windowFill,windowFill.target);sunLight=sun;sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.radius=3;Object.assign(sun.shadow.camera,{left:-14,right:14,top:12,bottom:-12,near:1,far:60});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.025;scene.add(sun,sun.target);
 const task=new T.SpotLight(0xffd6a8,15,9,.62,.9,2);task.position.set(-5.75,3.2,-2.6);task.target.position.set(-5.75,0,-2.3);room.add(task,task.target);const back=new T.SpotLight(0xffd6a8,6,7,.8,.95,2);back.position.set(-6,3.2,-5.2);back.target.position.set(-6,0,-5.6);room.add(back,back.target);const read=new T.PointLight(0xffd39a,5,4.5,2);read.position.set(-8.95,1.5,2.75);interiorPent.add(read);const warm=new T.PointLight(0xffdda7,7,5,2);warm.position.set(-4.75,1.55,5.15);room.add(warm);
 material('seam',{color:0x9c8a72,roughness:1});material('glassPane',{color:0x9fb6b8,roughness:.08,metalness:.1,transparent:true,opacity:.22,depthWrite:false});
 city();tower();furnish();flush();
 // edit: the floor's own curved slab as the pick target, and only the chosen floor's glazing lit (the package lit a box)
 const bay=bayGeometry();for(let f=1;f<=24;f++){floors[f].geometry.dispose();floors[f].geometry=bay;floors[f].position.set(0,fy(f),0)}
 scene.remove(highlight);
 glazing=new T.Mesh(new T.BoxGeometry(19.9,2.95,.06),new T.MeshBasicMaterial({color:0xffcf8a,transparent:true,opacity:.6,depthWrite:false}));glazing.geometry.translate(0,1.65,6.34);scene.add(glazing);
 let c2=document.createElement('canvas');c2.width=c2.height=64;let g=c2.getContext('2d'),grad=g.createRadialGradient(32,32,0,32,32,32);grad.addColorStop(0,'rgba(52,29,8,.39)');grad.addColorStop(.55,'rgba(52,30,12,.21)');grad.addColorStop(1,'rgba(52,30,12,0)');g.fillStyle=grad;g.fillRect(0,0,64,64);mat.ao=new T.MeshBasicMaterial({map:new T.CanvasTexture(c2),transparent:true,depthWrite:false});for(let [x,z,w,d] of furniture)shadow(x,z,w*1.5,d*1.6);
 ready=true;const w=stage.clientWidth,h=stage.clientHeight;camera.aspect=w/h;
 detailMode=phone.matches||params.has('enter');selectFloor(selected);
 const at=params.get('at'),fromTour=params.has('enter');
 if(walks(selected)&&(at==='room'||fromTour&&reduced.matches)){apply(roomPose('Great Room'));inside=true;current='Great Room';setUrl(selected,'room');syncLook()}
 marker=new T.Mesh(new T.RingGeometry(.15,.21,48),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.85,depthWrite:false}));marker.rotation.x=-Math.PI/2;marker.visible=false;marker.userData.hover=false;scene.add(marker);
 resize();new ResizeObserver(resize).observe(stage);
 const m=fromTour&&!inside&&walks(selected)?matchedPose(selected):null;
 if(m){apply(m);renderer.render(scene,camera)}
 ui();html.classList.add('w-ready');if(shotName&&inside){runShot();return}
 // from the tower page: the photograph dissolves into the model with the camera already moving through the bay; without the
 // hand-over, Closer view on the chosen floor first
 if(m){photoOut(()=>enter(selected,true))}
 else{photoOut();if(fromTour&&!inside&&walks(selected))setTimeout(()=>enter(selected),phone.matches?450:350)}
 }catch(e){fallback(e)}
}
addEventListener('pageshow',e=>{if(!e.persisted)return;fade=null;html.classList.remove('w-handoff');html.style.removeProperty('--we-o');if(ready){renderer.render(scene,camera);drawSoon()}});
$('floor').onchange=e=>{selectFloor(e.target.value);frameCloser()};
$('up').onclick=()=>stepFloor(1);$('down').onclick=()=>stepFloor(-1);
$('action').onclick=()=>enter(selected);$('back').addEventListener('click',backToTower);$('pent').onclick=()=>{keys.clear();walkTarget=null;visitPent()};$('detail').onclick=planToggle;$('cut').onclick=planToggle;
$('rooms').onclick=()=>roomsOpen($('rooms').getAttribute('aria-expanded')!=='true');
$('inquire').addEventListener('click',inquire);$('inquire2').addEventListener('click',inquire);$('iqclose').onclick=()=>$('iqdlg').close();
$('iqdlg').addEventListener('click',e=>{if(e.target===$('iqdlg'))$('iqdlg').close()});
// Pause holds the camera where it is (Space too); Back from a paused move turns round through the same bay
function togglePause(){if(!tour)return;paused=!paused;prev=0;ui();drawSoon()}
$('pause').onclick=togglePause;
// the step buttons walk or turn for as long as they are held; a keyboard press gives a short step
const STEP={left:'left',right:'right',ahead:'ahead',back:'back'};
for(const btn of document.querySelectorAll('[data-step]')){const k=STEP[btn.dataset.step],on=e=>{e.preventDefault();keys.add(k);btn.setPointerCapture?.(e.pointerId);drawSoon()},off=()=>keys.delete(k);
 btn.addEventListener('pointerdown',on);for(const t of ['pointerup','pointercancel','lostpointercapture'])btn.addEventListener(t,off);
 btn.addEventListener('click',e=>{if(e.detail===0){keys.add(k);drawSoon();setTimeout(off,280)}})}
let drag=null;
$('gl').onpointerdown=e=>{if(!ready||tour)return;drag={lx:e.clientX,ly:e.clientY,lt:e.timeStamp,dist:0};dragging=inside&&!planMode;if(dragging){look.vy=look.vp=0;walkTarget=null}$('gl').setPointerCapture(e.pointerId)};
$('gl').onpointermove=e=>{if(!ready||tour)return;if(drag){const dx=e.clientX-drag.lx,dy=e.clientY-drag.ly,dt=Math.max(8,e.timeStamp-drag.lt)/1000;drag.dist+=Math.abs(dx)+Math.abs(dy);drag.lx=e.clientX;drag.ly=e.clientY;drag.lt=e.timeStamp;
 if(dragging){const g=phone.matches?.0055:.0042;look.ty+=dx*g;look.tp+=dy*g;look.vy=look.vy*.5+dx*g/dt*.5;look.vp=look.vp*.5+dy*g/dt*.5;drawSoon()}}
 else if(!inside&&e.pointerType!=='touch'){const f=levelAt(e);if(f!==hover){hover=f;ui();drawSoon()}}
 else if(inside&&!planMode&&marker&&e.pointerType!=='touch'){const p=floorAt(e);marker.userData.hover=!!p;if(p&&!walkTarget)marker.position.set(p.x,room.position.y+.07,p.z);drawSoon()}};
// a tap on a balcony chooses its floor; a tap on the chosen floor's balcony steps inside; inside, a tap on the floor walks there
$('gl').onpointerup=e=>{if(drag&&drag.dist<8){if(!inside){const f=levelAt(e);if(f>0){if(f===selected)enter(f);else{selectFloor(f);frameCloser()}}}
 else if(!planMode){const p=floorAt(e);if(p){walkTarget=p;look.vy=look.vp=0}}}
 if(drag&&dragging&&e.timeStamp-drag.lt>70)look.vy=look.vp=0;drag=null;dragging=false;drawSoon()};
$('gl').onpointercancel=()=>{drag=null;dragging=false};$('gl').onpointerleave=()=>{if(marker)marker.userData.hover=false;if(!drag&&!inside&&hover){hover=0;ui()}drawSoon()};
let wheelAt=0;$('gl').addEventListener('wheel',e=>{if(inside||!ready||tour)return;e.preventDefault();if(e.timeStamp-wheelAt<160||Math.abs(e.deltaY)<4)return;wheelAt=e.timeStamp;stepFloor(e.deltaY<0?1:-1)},{passive:false});
const KEY={ArrowUp:'ahead',w:'ahead',W:'ahead',ArrowDown:'back',s:'back',S:'back',ArrowLeft:'left',q:'left',Q:'left',ArrowRight:'right',e:'right',E:'right',a:'sl',A:'sl',d:'sr',D:'sr'};
document.addEventListener('keydown',e=>{if(['SELECT','INPUT','TEXTAREA'].includes(e.target.tagName)||e.metaKey||e.ctrlKey||e.altKey||$('iqdlg').open)return;
 if(e.key===' '&&tour&&e.target.tagName!=='BUTTON'){e.preventDefault();togglePause();return}
 if(!inside){if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();stepFloor(e.key==='ArrowUp'?1:-1)}return}
 const k=KEY[e.key];if(!k||tour||planMode)return;e.preventDefault();keys.add(k);drawSoon()});
document.addEventListener('keyup',e=>{const k=KEY[e.key];if(k)keys.delete(k)});addEventListener('blur',()=>keys.clear());
init().catch(fallback);
