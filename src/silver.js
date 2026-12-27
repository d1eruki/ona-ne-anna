import { gsap } from "gsap";
import { ShaderMaterial, Vector2 } from "three";

// Both renderers sample the same moving reflection, even when prices load later.
export const pointer = new Vector2();
const target = new Vector2();
const redraws = new Set();
let motionQuery;
let active = false;

function update(_, ms) {
  pointer.lerp(target, 1 - Math.exp(-ms / 75));
  if (pointer.distanceToSquared(target) < 0.00001) {
    pointer.copy(target);
    gsap.ticker.remove(update);
    active = false;
  }
  for (const redraw of redraws) redraw();
}

function move(event) {
  if (event.pointerType !== "mouse" || motionQuery.matches) return;
  target.set(
    (2 * event.clientX) / innerWidth - 1,
    1 - (2 * event.clientY) / innerHeight,
  );
  if (!active) {
    active = true;
    gsap.ticker.add(update, false, true);
  }
}

function reset() {
  target.set(0, 0);
  pointer.set(0, 0);
  update(0, 0);
}

export function onSilverChange(reduced, redraw) {
  if (!redraws.size) {
    window.addEventListener("pointermove", move, true);
    motionQuery = reduced;
    motionQuery.addEventListener("change", reset);
  }
  redraws.add(redraw);
  return () => {
    redraws.delete(redraw);
    if (!redraws.size) {
      window.removeEventListener("pointermove", move, true);
      motionQuery.removeEventListener("change", reset);
      motionQuery = null;
      reset();
    }
  };
}

export const silverShader = `
  uniform vec2 pointer;
  float highlight(float x,float width){
    return exp(-x*x/(width*width));
  }
  vec3 silver(vec3 n, vec2 vUv){
    vec3 view=normalize(vec3((vUv-.5)*vec2(.56,.32)-pointer*.18,-1.));
    vec3 r=reflect(view,n);

    // Broad overhead light above a warm, darker reflected floor.
    float horizon=r.y-.24*r.x+.14*r.z+.62*(vUv.y-.5);
    float panel=dot(r,vec3(.84,.22,.49));
    vec3 floorColor=vec3(.24,.19,.17)*(.38+.62*smoothstep(-.85,.2,horizon));
    floorColor*=1.-.91*highlight(panel-.72,.18);
    vec3 metal=mix(floorColor,vec3(.55,.56,.58)+.4*highlight(horizon-.55,.24),smoothstep(.12,.4,horizon));
    metal+=vec3(.38)*highlight(horizon-.32,.07)
          +vec3(.55)*highlight(panel+.36,.075)
          +vec3(.24)*highlight(horizon+.62,.09);
    return metal;
  }
`;

export function chainSilver() {
  return new ShaderMaterial({
    uniforms: { pointer: { value: pointer } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec2 vFrame;
      void main(){
        vNormal=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        // Keep the lighting continuous across links in the orthographic view.
        vFrame=gl_Position.xy*.5+.5;
      }`,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec2 vFrame;
      ${silverShader}
      void main(){
        gl_FragColor=vec4(silver(normalize(vNormal),vFrame),1.);
        #include <colorspace_fragment>
      }`,
  });
}
