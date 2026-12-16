import * as T from './lib/three.module.min.js';

const loader = new T.TextureLoader();
const maps = await Promise.all(
  ['coast', 'midnight'].map(async (name) => {
    const tex = await loader.loadAsync('assets/' + name + '.webp');
    tex.colorSpace = T.SRGBColorSpace;
    return { value: tex };
  }),
);
export function atmosphere() {
  const sky = new T.Mesh(
    new T.SphereGeometry(900, 36, 22),
    new T.ShaderMaterial({
      uniforms: { day: maps[0], night: maps[1], turn: { value: 0 } },
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      uniform sampler2D day,night;
      uniform float turn;
      varying vec3 dir;
      void main(){
        vec3 v=normalize(dir);
        float a=atan(v.x,-v.z)-turn;
        float east=atan(sin(a),cos(a)),west=atan(-sin(a),-cos(a));
        float y=.235+asin(v.y)*.86;
        vec3 gold=texture2D(day,vec2(.5+east/3.5,y)).rgb;
        gold*=vec3(1.13,.77,1.19);
        gold.b+=gold.r*.135;
        vec3 blue=texture2D(night,vec2(.5+west/3.5,y)).rgb;
        vec3 sky=mix(gold,blue,smoothstep(1.397,1.741,abs(east)));
        sky=mix(sky,vec3(.018,.021,.065),smoothstep(.88,1.15,y)+1.-smoothstep(-.13,.045,y));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
      side: T.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  sky.renderOrder = -10;
  return sky;
}
