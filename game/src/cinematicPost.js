import * as THREE from 'three';

const VERT_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAG_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform vec2 uResolution;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform float uFocusDistance;
  uniform float uAperture;
  uniform float uMaxBlur;
  uniform vec2 uMotionVec;
  uniform float uMotionStrength;
  uniform float uVignette;
  uniform float uDepthEnabled;

  varying vec2 vUv;

  float linearizeDepth(float depthSample) {
    float zNdc = depthSample * 2.0 - 1.0;
    return (2.0 * uCameraNear * uCameraFar) /
      max(0.0001, (uCameraFar + uCameraNear - zNdc * (uCameraFar - uCameraNear)));
  }

  void main() {
    vec2 texel = 1.0 / max(uResolution, vec2(1.0));
    vec4 baseColor = texture2D(tDiffuse, vUv);
    vec3 color = baseColor.rgb;

    // 1. Depth of Field (8-tap Poisson disk bokeh when depth texture is supported)
    if (uDepthEnabled > 0.5 && uAperture > 0.0001) {
      float rawDepth = texture2D(tDepth, vUv).r;
      float viewDist = linearizeDepth(rawDepth);
      float coc = clamp(abs(viewDist - uFocusDistance) * uAperture, 0.0, uMaxBlur);

      if (coc > 0.35) {
        vec2 offsets[8];
        offsets[0] = vec2(-0.707, -0.707);
        offsets[1] = vec2( 0.707, -0.707);
        offsets[2] = vec2(-0.707,  0.707);
        offsets[3] = vec2( 0.707,  0.707);
        offsets[4] = vec2(-1.0,    0.0);
        offsets[5] = vec2( 1.0,    0.0);
        offsets[6] = vec2( 0.0,   -1.0);
        offsets[7] = vec2( 0.0,    1.0);

        vec3 accum = color * 0.20;
        for (int i = 0; i < 8; i++) {
          vec2 sampleUv = clamp(vUv + offsets[i] * texel * coc, vec2(0.001), vec2(0.999));
          accum += texture2D(tDiffuse, sampleUv).rgb * 0.10;
        }
        color = accum;
      }
    }

    // 2. Subtle Directional Motion Blur during fast camera pans / high-speed shots
    if (uMotionStrength > 0.001) {
      vec2 vel = uMotionVec * uMotionStrength;
      vec3 mAccum = color * 0.36;
      mAccum += texture2D(tDiffuse, clamp(vUv - vel * 0.35, vec2(0.001), vec2(0.999))).rgb * 0.20;
      mAccum += texture2D(tDiffuse, clamp(vUv + vel * 0.35, vec2(0.001), vec2(0.999))).rgb * 0.20;
      mAccum += texture2D(tDiffuse, clamp(vUv - vel * 0.75, vec2(0.001), vec2(0.999))).rgb * 0.12;
      mAccum += texture2D(tDiffuse, clamp(vUv + vel * 0.75, vec2(0.001), vec2(0.999))).rgb * 0.12;
      color = mAccum;
    }

    // 3. Subtle Broadcast Cinema Lens Vignette
    if (uVignette > 0.001) {
      vec2 centered = vUv * 2.0 - 1.0;
      float distSq = dot(centered, centered);
      float vig = clamp(1.0 - distSq * uVignette, 0.52, 1.0);
      color *= vig;
    }

    gl_FragColor = vec4(color, 1.0);
  }
`;

export function createCinematicPostProcessor(renderer) {
  const gl = renderer.getContext();
  const isWebGL2 = Boolean(renderer.capabilities?.isWebGL2);
  const depthExt = !isWebGL2 ? gl.getExtension('WEBGL_depth_texture') : null;
  const depthSupported = isWebGL2 || Boolean(depthExt);

  const size = new THREE.Vector2();
  renderer.getDrawingBufferSize(size);
  const initW = Math.max(1, Math.floor(size.x));
  const initH = Math.max(1, Math.floor(size.y));

  let renderTarget = null;
  let postScene = null;
  let postCamera = null;
  let postMaterial = null;
  let supported = false;

  try {
    renderTarget = new THREE.WebGLRenderTarget(initW, initH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
    });

    if (depthSupported) {
      const depthTex = new THREE.DepthTexture(initW, initH);
      depthTex.type = isWebGL2 ? THREE.FloatType : THREE.UnsignedShortType;
      depthTex.minFilter = THREE.NearestFilter;
      depthTex.magFilter = THREE.NearestFilter;
      renderTarget.depthTexture = depthTex;
    }

    postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    postScene = new THREE.Scene();

    postMaterial = new THREE.ShaderMaterial({
      vertexShader: VERT_SHADER,
      fragmentShader: FRAG_SHADER,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: renderTarget.texture },
        tDepth: { value: renderTarget.depthTexture },
        uResolution: { value: new THREE.Vector2(initW, initH) },
        uCameraNear: { value: 0.5 },
        uCameraFar: { value: 360.0 },
        uFocusDistance: { value: 24.0 },
        uAperture: { value: 0.0 },
        uMaxBlur: { value: 3.5 },
        uMotionVec: { value: new THREE.Vector2(0, 0) },
        uMotionStrength: { value: 0.0 },
        uVignette: { value: 0.22 },
        uDepthEnabled: { value: depthSupported ? 1.0 : 0.0 },
      },
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMaterial);
    quad.frustumCulled = false;
    postScene.add(quad);
    supported = true;
  } catch {
    supported = false;
  }

  function resize() {
    if (!supported || !renderTarget) return;
    renderer.getDrawingBufferSize(size);
    const w = Math.max(1, Math.floor(size.x));
    const h = Math.max(1, Math.floor(size.y));
    renderTarget.setSize(w, h);
    postMaterial.uniforms.uResolution.value.set(w, h);
  }

  function render(scene, camera, params) {
    if (!supported || !renderTarget) {
      renderer.render(scene, camera);
      return;
    }

    const u = postMaterial.uniforms;
    u.uCameraNear.value = camera.near;
    u.uCameraFar.value = camera.far;
    u.uFocusDistance.value = params?.focusDistance ?? 24.0;
    u.uAperture.value = params?.aperture ?? 0.0;
    u.uMaxBlur.value = params?.maxBlur ?? 3.5;
    u.uMotionVec.value.set(params?.motionX ?? 0, params?.motionY ?? 0);
    u.uMotionStrength.value = params?.motionStrength ?? 0.0;
    u.uVignette.value = params?.vignette ?? 0.22;

    renderer.setRenderTarget(renderTarget);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCamera);
  }

  return {
    resize,
    render,
    isSupported: () => supported,
    isDepthOfFieldSupported: () => supported && depthSupported,
  };
}
