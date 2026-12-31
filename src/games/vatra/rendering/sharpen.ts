import { RepeatWrapping, type Data3DTexture, type DataArrayTexture, type Texture, type WebGLRenderer } from 'three';

/**
 * Makes floors sharper or softer at a flat angle without sending a single picture to the card again: most of them are closed by then.
 * Only what repeats or was sharp from the beginning is asked, a face or a leaf does not lie flat.
 */
export function sharpen(r: WebGLRenderer, all: Iterable<Texture>, sharp: number): void {
  const how = r.extensions.get('EXT_texture_filter_anisotropic') as EXT_texture_filter_anisotropic | null;
  const n = Math.max(1, Math.min(sharp, r.capabilities.getMaxAnisotropy()));
  const gl = r.getContext() as WebGL2RenderingContext;
  const seen = new Set<Texture>();
  for (const t of all) {
    if (seen.has(t)) continue;
    seen.add(t);
    if (!(t.userData.flat ??= t.anisotropy > 1 || (t.wrapS === RepeatWrapping && t.generateMipmaps))) continue;
    t.anisotropy = n;
    const there = (r.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!how || !there) continue;
    const kind = (t as DataArrayTexture).isDataArrayTexture ? gl.TEXTURE_2D_ARRAY : (t as Data3DTexture).isData3DTexture ? gl.TEXTURE_3D : gl.TEXTURE_2D;
    r.state.bindTexture(kind, there);
    gl.texParameterf(kind, how.TEXTURE_MAX_ANISOTROPY_EXT, n);
    r.state.unbindTexture();
  }
}
