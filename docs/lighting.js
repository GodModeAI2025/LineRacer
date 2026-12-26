import * as T from './lib/three.module.min.js';
import { roadTexture, texture } from './paint.js';
import { atmosphere } from './panorama.js?v=2.1';

const val = (value) => ({ value });
const target = () => new T.WebGLRenderTarget(1, 1);
const vertex = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
function pass(uniforms, fragmentShader) {
  return new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    }),
  );
}

export class Lighting {
  constructor(renderer, scene, small) {
    this.renderer = renderer;
    this.small = small;
    this.reflection = target();
    this.rearView = target();
    this.flip = pass(
      { image: val(this.rearView.texture) },
      `
      varying vec2 v;
      uniform sampler2D image;
      void main(){
        gl_FragColor=texture2D(image,vec2(1.-v.x,v.y));
        #include <colorspace_fragment>
      }`,
    );
    this.mirror = new T.PerspectiveCamera();
    this.matrix = new T.Matrix4();
    this.plane = new T.Plane();
    this.sky = atmosphere();
    scene.add(this.sky);
    this.screen = new T.WebGLRenderTarget(1, 1, { samples: small ? 0 : 4 });
    this.halo = target();
    this.postCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.res = val(new T.Vector2());
    this.bloom = pass(
      { image: val(this.screen.texture), px: this.res },
      `
      varying vec2 v;
      uniform sampler2D image;
      uniform vec2 px;
      void main(){
        vec3 a=vec3(0.);
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec3 c=texture2D(image,v+vec2(float(i),float(j))*px*1.35).rgb;
          a+=c*smoothstep(.33,1.,max(max(c.r,c.g),c.b));
        }
        gl_FragColor=vec4(a/9.,1.);
      }`,
    );
    this.motion = val(0);
    this.composite = pass(
      { image: val(this.screen.texture), light: val(this.halo.texture), px: this.res, motion: this.motion },
      `
      varying vec2 v;
      uniform sampler2D image,light;
      uniform vec2 px;
      uniform float motion;
      void main(){
        vec2 dir=v-vec2(.5,.46);
        float edge=smoothstep(.2,.65,length(dir*vec2(1.,.75)));
        vec3 c=texture2D(image,v).rgb;
        if(motion>.1&&edge>.05){
          vec2 stride=dir*motion*edge*.0052;
          c=(c*3.+texture2D(image,v-stride).rgb+texture2D(image,v-2.*stride).rgb+texture2D(image,v-3.*stride).rgb)*.16667;
        }
        vec3 shine=vec3(0.);
        for(int i=0;i<8;i++){
          float a=float(i)*.7854;
          vec2 d=vec2(cos(a),sin(a))*px;
          shine+=texture2D(light,v+d*5.).rgb*.036;
          shine+=texture2D(light,v+d*16.).rgb*.021;
          shine+=texture2D(light,v+d*vec2(32.,2.)).rgb*.009;
        }
        c+=shine*(.5-.14*smoothstep(.35,1.,max(c.r,max(c.g,c.b))));
        c=mix(vec3(dot(c,vec3(.21,.72,.07))),c,1.08);
        c*=1.02-.23*edge;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    );
    const noise = texture(512, 512, (c, w, h) => {
      const pixels = c.createImageData(w, h);
      for (let i = 0; i < pixels.data.length; i += 4) {
        pixels.data[i] = Math.random() * 255;
        pixels.data[i + 1] = Math.random() * 255;
        pixels.data[i + 2] = Math.random() * 255;
        pixels.data[i + 3] = 255;
      }
      c.putImageData(pixels, 0, 0);
    });
    noise.colorSpace = T.NoColorSpace;
    this.road = new T.ShaderMaterial({
      uniforms: {
        mirror: val(this.reflection.texture),
        asphalt: val(roadTexture()),
        noiseMap: val(noise),
        projected: val(this.matrix),
        reflectionStrength: val(1),
      },
      side: T.DoubleSide,
      vertexShader: `
        uniform mat4 projected;
        varying vec4 refl;
        varying vec2 coord;
        varying float depth;
        void main(){
          vec4 wp=modelMatrix*vec4(position,1.);
          coord=uv;
          refl=projected*wp;
          gl_Position=projectionMatrix*viewMatrix*wp;
          depth=gl_Position.w;
        }`,
      fragmentShader: `
        uniform sampler2D asphalt,mirror,noiseMap;
        uniform float reflectionStrength;
        varying vec4 refl;
        varying vec2 coord;
        varying float depth;
        void main(){
          vec3 base=texture2D(asphalt,coord).rgb;
          vec3 g=texture2D(noiseMap,coord*vec2(1.7,2.4)).rgb-.5;
          vec3 wet=texture2D(noiseMap,coord*vec2(.016,.03)).rgb;
          vec2 uv=refl.xy/max(.001,refl.w)*.5+.5;
          float water=smoothstep(.27,.72,wet.r*.73+wet.b*.27);
          uv+=g.xy*vec2(.005,.031)*(1.-.55*water)+.007*(wet.xy-.5);
          vec3 lit=texture2D(mirror,uv).rgb*.4;
          for(int i=1;i<=3;i++){
            vec2 off=vec2(.001,.009)*float(i);
            lit+=.1*(texture2D(mirror,uv+off).rgb+texture2D(mirror,uv-off).rgb);
          }
          float dist=abs(coord.x-.5)*2.;
          float tyre=1.-smoothstep(.009,.051,abs(fract(coord.x*4.)-.5));
          float v=(.085+.30*water+.068*dist+g.z*.11)*reflectionStrength;
          v*=mix(.57,1.,smoothstep(4.,14.,depth))*(1.-smoothstep(24.,85.,depth));
          vec3 color=base*vec3(.60,.71,.88)*(1.-tyre*.19)+lit*v;
          color+=water*vec3(.003,.011,.022);
          color+=vec3(.05,.46,.54)*pow(dist,36.)*(.54+.32*g.y);
          color+=vec3(.093,.012,.036)*pow(dist,6.);
          color=mix(color,vec3(.125,.076,.16),smoothstep(30.,365.,depth));
          gl_FragColor=vec4(color,1.);
          #include <colorspace_fragment>
        }`,
    });
  }
  resize(w, h) {
    const scale = this.small ? 0.36 : 0.52;
    this.reflection.setSize(Math.ceil(w * scale), Math.ceil(h * scale));
    const width = Math.ceil(Math.min(w * 0.36, h * 0.44));
    this.rearView.setSize(width, Math.ceil(width / 3.54));
    this.screen.setSize(w, h);
    this.halo.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
    this.res.value.set(1 / w, 1 / h);
  }
  render(scene, camera, track, bike, speed) {
    const { renderer, mirror } = this;
    const frame = track.at(bike.d);
    const origin = track.point(bike.d);
    const up = new T.Vector3(
      -frame.rx * frame.bank - frame.rz * frame.grade,
      1,
      -frame.rz * frame.bank + frame.rx * frame.grade,
    ).normalize();
    this.plane.setFromNormalAndCoplanarPoint(up, origin);
    this.plane.constant += 0.04;
    mirror.copy(camera);
    mirror.position.sub(origin).reflect(up).add(origin);
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(up);
    mirror.lookAt(camera.getWorldDirection(new T.Vector3()).reflect(up).add(mirror.position));
    mirror.updateMatrixWorld();
    this.matrix.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    this.sky.position.copy(mirror.position);
    this.sky.material.uniforms.turn.value = track.offset;
    this.road.visible = false;
    renderer.clippingPlanes = [this.plane];
    renderer.setRenderTarget(this.reflection);
    renderer.render(scene, mirror);
    renderer.clippingPlanes = [];
    this.road.visible = true;
    this.sky.position.copy(camera.position);
    renderer.setRenderTarget(this.screen);
    renderer.render(scene, camera);
    this.motion.value = speed;
    renderer.setRenderTarget(this.halo);
    renderer.render(this.bloom, this.postCamera);
    renderer.setRenderTarget(null);
    renderer.render(this.composite, this.postCamera);
  }
}
