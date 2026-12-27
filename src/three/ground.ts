import * as THREE from 'three';

export type GroundKind = 'table' | 'water' | 'city' | 'fields' | 'meadow' | 'plateau';

/** Colours by role: `far` is the colour everything fades to, `near` the one beside the board. */
export interface GroundColors { far: string; near: string; a?: string; b?: string; c?: string }

/** `d` is the distance to the board's edge, `w` the place in the board's own axes, both in units of the small board. */
const BODY: Record<GroundKind, string> = {
  table: `
    float plank=smoothstep(.0,.035,abs(fract(p.y/3.2)-.5)*2.)*.5+.5;
    float grain=sin(p.x*.7+sin(p.y*2.1)*1.6)*.5+.5;
    col=mix(far,near,grain*.35+.15)*mix(.86,1.,plank);
    col*=mix(.72,1.,smoothstep(0.,2.2,d));`,
  water: `
    float e=d*f+sin(p.x*.55+t*.6)*.35+sin(p.y*.7-t*.5)*.35;
    col=mix(near,far,smoothstep(0.,9.,e));
    float wave=smoothstep(.09,.0,abs(fract(e*.36-t*.09)-.5));
    col=mix(col,vec3(1.),wave*.3*exp(-max(e,0.)*.6));
    float glint=smoothstep(.985,1.,sin(p.x*1.7+t*.3)*sin(p.y*4.3+p.x*.4));
    col+=glint*.05;
    if(bank>0.){
      float shore=d+(noise(g*.32)-.5)*3.2-bank;
      vec3 land=mix(a,b,noise(g*.55)*.7+noise(g*2.1)*.3);
      col=mix(col,vec3(1.),smoothstep(.55,.0,abs(shore+.55+sin(t*.8)*.12))*.4);
      col=mix(col,c,smoothstep(-.25,.05,shore));
      col=mix(col,land,smoothstep(.5,1.3,shore));
    }`,
  // Pavement, a ring road, then blocks of houses with streets between them.
  city: `
    vec2 st=vec2(street(w.x),street(w.y));
    float s=min(st.x,st.y);
    vec2 slab=abs(fract(w*.9)-.5);
    vec3 pave=near*(1.-smoothstep(.45,.5,max(slab.x,slab.y))*.09*fine);
    float along=st.x<st.y?w.y:w.x;
    float outside=step(4.3,d);
    vec3 road=a;
    float mid=mix(abs(d-2.8),s,outside);
    along=mix(abs(w.x)>abs(w.y)?w.y:w.x,along,outside);
    road=mix(road,c,smoothstep(.1,.05,mid)*step(.45,fract(along/1.7))*fine);
    float isRoad=mix(step(1.3,d),step(s,1.15),outside);
    float lawn=step(.62,hash(floor((w+vec2(.0))/10.6)))*smoothstep(1.7,1.8,s);
    vec3 block=mix(pave,b,lawn*outside);
    col=mix(block,road,isRoad);
    col=mix(col,near*1.08,(1.-isRoad)*smoothstep(1.32,1.2,s)*outside*fine);`,
  fields: `
    vec2 r=vec2(g.x*.98+g.y*.2,g.y*.98-g.x*.2);
    r.x+=sin(r.y*.16)*1.4; r.y+=sin(r.x*.13)*.8;
    vec2 size=vec2(7.4,4.6), cell=floor(r/size), in_=(fract(r/size)-.5)*size;
    float h=hash(cell);
    float edge=min(size.x*.5-abs(in_.x),size.y*.5-abs(in_.y));
    vec3 rice=h<.36?a:h<.7?b:c;
    float rows=sin(in_.y*8.5)*.5+.5;
    rice*=1.-rows*.13*fine;
    rice*=1.+sin(g.x*.42+g.y*.27-t*.9)*.05;
    if(h>.9){ float lit=min(1.,(a.r+a.g+a.b)); rice=mix(vec3(.55,.78,.82)*lit,a,rows*.55); rice+=lit*smoothstep(.97,1.,sin(g.x*2.+t*.4)*sin(g.y*3.))*.12; }
    col=mix(near*1.25,rice,smoothstep(.16,.3,edge));
    col=mix(near,col,smoothstep(1.9,2.5,d+(noise(g*.8)-.5)*.8));`,
  meadow: `
    float n=noise(g*.16)*.6+noise(g*.5)*.4;
    col=mix(a,b,smoothstep(.25,.75,n));
    col=mix(col,c,smoothstep(.72,.8,noise(g*1.7+4.))*.35*fine);
    col=mix(near,col,smoothstep(.6,2.6,d+(noise(g*.7)-.5)));`,
  // Red basalt soil with rows of coffee, and grassland between the plantations.
  plateau: `
    vec2 r=vec2(g.x*.94-g.y*.34,g.y*.94+g.x*.34);
    vec2 size=vec2(13.,9.5), cell=floor(r/size), in_=(fract(r/size)-.5)*size;
    float h=hash(cell+3.);
    float edge=min(size.x*.5-abs(in_.x),size.y*.5-abs(in_.y));
    float n=noise(g*.4)*.6+noise(g*1.6)*.4;
    vec3 grass=mix(b,b*1.16,n);
    vec2 bush=vec2(fract(in_.x*.8)-.5,fract(in_.y*.8)-.5);
    vec3 farm=mix(a*(.94+n*.14),c,smoothstep(.36,.27,length(bush))*mix(.45,1.,fine));
    float road=smoothstep(.5,.35,edge);
    col=mix(mix(grass,farm,step(.42,h)),a*1.12,road);
    col=mix(near,col,smoothstep(.8,2.4,d+(noise(g*.7)-.5)));`,
};

export class Ground {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  /** `half` is half the board, `turn` its rotation, `scale` how much bigger it is than the small board. `bank` puts a shore that far away. */
  constructor(kind: GroundKind, colors: GroundColors, half: number, turn: number, scale: number, bank = 0) {
    const color = (c = '#ffffff') => ({ value: new THREE.Color(c) });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        t: { value: 0 }, dim: { value: 1 }, snow: { value: 0 }, halfW: { value: half + 0.55 }, turn: { value: turn }, f: { value: scale }, bank: { value: bank },
        far: color(colors.far), near: color(colors.near), a: color(colors.a), b: color(colors.b), c: color(colors.c),
      },
      vertexShader: 'varying vec2 p; void main(){ p=(modelMatrix*vec4(position,1.)).xz; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }',
      fragmentShader: `
        varying vec2 p; uniform float t,halfW,turn,dim,snow,f,bank; uniform vec3 far,near,a,b,c;
        float hash(vec2 v){ return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 v){ vec2 i=floor(v),u=fract(v); u=u*u*(3.-2.*u);
          return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y); }
        float street(float x){ x=abs(x); return x<6.65?x:abs(mod(x-8.55,10.6)-5.3); }
        void main(){
          float co=cos(turn),si=sin(turn);
          vec2 w=vec2(p.x*co-p.y*si,p.x*si+p.y*co), g=p/f;
          vec2 q=abs(w)-halfW+1.1;
          float d=(length(max(q,0.))+min(max(q.x,q.y),0.)-1.1)/f;
          w/=f;
          // Fine lines would flicker far away, so they fade out.
          float fine=1.-smoothstep(22.,55.,length(g));
          vec3 col;
          ${BODY[kind]}
          ${kind === 'water' || kind === 'table' ? '' : `
          col=mix(col,vec3(.93,.96,1.),snow*(.72+noise(g*.6)*.2));
          col*=mix(.74,1.,smoothstep(-.1,1.5,d));
          col=mix(col,far,smoothstep(26.,75.,length(g)));`}
          gl_FragColor=vec4(col*dim,1.);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), this.material);
    this.mesh.position.y = -0.75;
  }

  set time(v: number) { this.material.uniforms.t.value = v; }
  set dim(v: number) { this.material.uniforms.dim.value = v; }
  set snow(v: number) { this.material.uniforms.snow.value = v; }
}
