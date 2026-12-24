import {
  DataTexture,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
} from "three";

// Read the browser's line breaks, including explicit breaks from the editor.
// Draw whole lines so the font can join glyphs like On and An.
function titleLines(title) {
  const range = new Range();
  const lines = new Map();
  for (const node of title.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE) continue;
    for (const match of node.data.matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const y = range.getBoundingClientRect().top;
      const line = lines.get(y);
      lines.set(y, line ? line + " " + match[0] : match[0]);
    }
  }
  return [...lines.values()];
}

function makeRelief(title, lines) {
  const source = document.createElement("canvas");
  const ctx = source.getContext("2d");
  const style = getComputedStyle(title);
  const em = parseFloat(style.fontSize);
  const lineHeight = parseFloat(style.lineHeight);
  const font = style.fontSize + " " + style.fontFamily;
  const spacing =
    style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
  ctx.font = font;
  ctx.letterSpacing = spacing;
  const metrics = lines.map((line) => ctx.measureText(line));
  const { fontBoundingBoxAscent, fontBoundingBoxDescent } = metrics[0];
  const baseline =
    (lineHeight + fontBoundingBoxAscent - fontBoundingBoxDescent) / 2;

  // Swashes can extend beyond both the advance width and the line box.
  // Keep the original text origin and leave room for the stroke and smoothing.
  let side = 0;
  let padding = 0;
  metrics.forEach((bounds, i) => {
    const y = baseline + i * lineHeight;
    side = Math.max(
      side,
      bounds.actualBoundingBoxLeft,
      bounds.actualBoundingBoxRight - title.offsetWidth,
    );
    padding = Math.max(
      padding,
      bounds.actualBoundingBoxAscent - y,
      y + bounds.actualBoundingBoxDescent - title.offsetHeight,
    );
  });
  side += em * 0.035;
  padding += em * 0.04;
  const boxWidth = title.offsetWidth + 2 * side;
  const boxHeight = title.offsetHeight + 2 * padding;
  const scale = Math.min(400 / em, 4096 / boxWidth, 4096 / boxHeight);
  const width = (source.width = Math.ceil(boxWidth * scale));
  const height = (source.height = Math.ceil(boxHeight * scale));
  ctx.scale(scale, scale);
  ctx.translate(side, padding);
  ctx.font = font;
  ctx.letterSpacing = spacing;
  ctx.lineWidth = em * 0.019;
  ctx.lineJoin = "round";
  lines.forEach((line, i) => {
    ctx.strokeText(line, 0, baseline + i * lineHeight);
    ctx.fillText(line, 0, baseline + i * lineHeight);
  });
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const distance = new Float32Array(width * height);

  // Two passes measure the distance inside each stroke to the closest edge.
  for (let i = 0; i < distance.length; i++) {
    const alpha = pixels[4 * i + 3] / 255;
    if (!alpha) continue;
    distance[i] =
      alpha < 1
        ? alpha
        : Math.min(
            1 + Math.min(distance[i - 1], distance[i - width]),
            Math.SQRT2 +
              Math.min(distance[i - width - 1], distance[i - width + 1]),
          );
  }
  for (let i = distance.length - 1; i >= 0; i--) {
    if (!distance[i]) continue;
    distance[i] = Math.min(
      distance[i],
      1 + Math.min(distance[i + 1], distance[i + width]),
      Math.SQRT2 + Math.min(distance[i + width - 1], distance[i + width + 1]),
    );
    pixels[4 * i] = Math.min(255, distance[i] * 8);
  }
  // Smooth only the reflection normals. Alpha keeps the original sharp tips.
  const smooth = new Float32Array(distance.length);
  for (const step of [1, width, 2, 2 * width]) {
    for (let i = 4 * step; i < distance.length - 4 * step; i++) {
      if (!distance[i]) continue;
      smooth[i] =
        (70 * distance[i] +
          56 * (distance[i - step] + distance[i + step]) +
          28 * (distance[i - 2 * step] + distance[i + 2 * step]) +
          8 * (distance[i - 3 * step] + distance[i + 3 * step]) +
          distance[i - 4 * step] +
          distance[i + 4 * step]) /
        256;
    }
    distance.set(smooth);
  }
  for (let i = 0; i < distance.length; i++) {
    if (!distance[i]) continue;
    pixels[4 * i + 1] = 128 + 30 * (distance[i - 2] - distance[i + 2]);
    pixels[4 * i + 2] =
      128 + 30 * (distance[i + 2 * width] - distance[i - 2 * width]);
  }
  const map = new DataTexture(pixels, width, height);
  map.flipY = true;
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return { map, padding, side };
}

function silver(pointer) {
  return new ShaderMaterial({
    uniforms: { relief: { value: null }, pointer: { value: pointer } },
    transparent: true,
    vertexShader: `
      uniform sampler2D relief;
      varying vec2 vUv;
      void main(){
        vUv=uv;
        vec3 raised=position;
        float depth=texture2D(relief,uv).r;
        raised.z=.06*sqrt(depth*(2.-depth));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(raised,1.);
      }`,
    fragmentShader: `
      uniform sampler2D relief;
      uniform vec2 pointer;
      varying vec2 vUv;

      float highlight(float x,float width){
        return exp(-x*x/(width*width));
      }
      void main(){
        vec4 surface=texture2D(relief,vUv);
        if(surface.a==0.) discard;
        vec2 slope=(surface.gb*255.-128.)/120.;
        float d=surface.r;
        float curve=.75*(1.-d)/sqrt(max(.035,d*(2.-d)));
        vec3 n=normalize(vec3(slope*curve,1.));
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
        gl_FragColor=vec4(metal,surface.a);
        #include <colorspace_fragment>
      }`,
  });
}

export async function mountTitles(titles, reduced) {
  if (!titles.length) return;
  const style = getComputedStyle(titles[0]);
  await document.fonts.load(
    style.fontSize + " " + style.fontFamily,
    Array.from(titles, (t) => t.textContent).join(""),
  );
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { alpha: true });
  if (!context) return;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 1;
  const pointer = new Vector2();
  const geometry = new PlaneGeometry(2, 2, 320, 100);
  const material = silver(pointer);
  scene.add(new Mesh(geometry, material));

  // One WebGL context serves all headings. Each keeps its last frame on screen.
  const outputs = new Map();
  const visible = new Set();
  function prepare(title) {
    const lines = titleLines(title);
    if (!lines.length || !title.offsetWidth || !title.offsetHeight) return;
    const { map, padding, side } = makeRelief(title, lines);
    const output = document.createElement("canvas");
    output.setAttribute("aria-hidden", "true");
    output.style.setProperty("--bleed-x", side + "px");
    output.style.setProperty("--bleed-y", padding + "px");
    const rect = title.getBoundingClientRect();
    const width = rect.width * (1 + (2 * side) / title.offsetWidth);
    const height = rect.height * (1 + (2 * padding) / title.offsetHeight);
    const ratio = Math.min(
      4,
      2048 / Math.max(width, height),
      Math.max(2, 1200 / width),
    );
    output.width = Math.round(width * ratio);
    output.height = Math.round(height * ratio);
    const result = { map, ctx: output.getContext("2d") };
    outputs.set(title, result);
    return result;
  }
  function paint(title) {
    const output = outputs.get(title) ?? prepare(title);
    if (!output) return;
    const { map, ctx } = output;
    const { width, height } = ctx.canvas;
    if (canvas.width < width || canvas.height < height)
      renderer.setSize(
        Math.max(width, canvas.width),
        Math.max(height, canvas.height),
        false,
      );
    renderer.setViewport(0, 0, width, height);
    material.uniforms.relief.value = map;
    renderer.render(scene, camera);
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(
      canvas,
      0,
      canvas.height - height,
      width,
      height,
      0,
      0,
      width,
      height,
    );
    if (!ctx.canvas.isConnected && !context.isContextLost())
      title.append(ctx.canvas);
  }
  function release(title) {
    const output = outputs.get(title);
    if (!output) return;
    output.map.dispose();
    output.ctx.canvas.remove();
    outputs.delete(title);
  }
  const target = new Vector2();

  let frame = 0;
  let previous = 0;

  function schedule() {
    if (visible.size && !frame) frame = requestAnimationFrame(draw);
  }
  function draw(time) {
    frame = 0;
    const elapsed = previous ? time - previous : 16;
    pointer.lerp(target, 1 - Math.exp(-elapsed / 75));
    if (pointer.distanceToSquared(target) < 0.00001) {
      pointer.copy(target);
      previous = 0;
    } else {
      previous = time;
      schedule();
    }
    for (const title of visible) {
      if (
        getComputedStyle(title).visibility === "visible" ||
        !outputs.has(title)
      )
        paint(title);
    }
  }
  function move(event) {
    if (event.pointerType !== "mouse" || reduced.matches) return;
    target.set(
      (2 * event.clientX) / innerWidth - 1,
      1 - (2 * event.clientY) / innerHeight,
    );
    schedule();
  }
  function resetMotion() {
    pointer.set(0, 0);
    target.set(0, 0);
    schedule();
  }
  const visibility = new IntersectionObserver((entries) => {
    const idle = !visible.size;
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    if (visible.size) {
      if (idle) pointer.copy(target);
      schedule();
    } else {
      cancelAnimationFrame(frame);
      frame = previous = 0;
    }
  });
  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries) release(target);
    schedule();
  });
  for (const title of titles) {
    visibility.observe(title);
    observer.observe(title);
  }
  window.addEventListener("pointermove", move, true);
  reduced.addEventListener("change", resetMotion);
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      outputs.forEach((_, title) => release(title));
      observer.disconnect();
      cancelAnimationFrame(frame);
      visibility.disconnect();
      window.removeEventListener("pointermove", move, true);
      reduced.removeEventListener("change", resetMotion);

      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
    { once: true },
  );
}
