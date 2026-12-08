varying vec3 vWorldPosition;
uniform vec3 uTopColor;
uniform vec3 uHorizonColor;
uniform vec3 uGlowColor;

void main() {
  vec3 dir = normalize(vWorldPosition);
  float h = clamp(dir.y * 1.4, 0.0, 1.0);
  vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.65));

  float horizonBand = exp(-abs(dir.y) * 9.0);
  col += uGlowColor * horizonBand * 0.28;

  gl_FragColor = vec4(col, 1.0);
}
