/**
 * What stands at this dot of the picture already, on the tiers that have a last pass. `seen()`: how many metres away it is.
 * `behind()`: how many metres of air there are between this and the next solid thing. Without a last pass there is always air.
 */
export const SEEN = /* glsl */ `
#ifdef DEPTHS
uniform highp sampler2D uDepth;
uniform vec4 uDepthK;
float seen() { float z = textureLod(uDepth, gl_FragCoord.xy * uDepthK.zw, 0.0).r; return uDepthK.x * uDepthK.y / (uDepthK.y - z * (uDepthK.y - uDepthK.x)); }
float behind() { return seen() - 1.0 / gl_FragCoord.w; }
#else
float behind() { return 9.0; }
#endif
`;
