import * as THREE from 'three'

/**
 * Bends people with only the bones that move each point. More than half of the points follow a single bone, while the
 * code in three.js always reads four. Only people use skinned meshes here, and they need no bind matrices.
 */
export function leanSkinning() {
  const c = THREE.ShaderChunk
  c.skinning_pars_vertex = /* glsl */ `
#ifdef USE_SKINNING
  uniform highp sampler2D boneTexture;
  // Four bones fill a row of the picture, and each takes four texels.
  mat4 getBoneMatrix(const in float i) {
    int b = int(i);
    ivec2 at = ivec2((b & 3) * 4, b >> 2);
    return mat4(texelFetch(boneTexture, at, 0), texelFetch(boneTexture, at + ivec2(1, 0), 0),
      texelFetch(boneTexture, at + ivec2(2, 0), 0), texelFetch(boneTexture, at + ivec2(3, 0), 0));
  }
#endif`
  c.skinbase_vertex = /* glsl */ `
#ifdef USE_SKINNING
  mat4 skinMatrix = mat4(0.0);
  if (skinWeight.x > 0.0) skinMatrix += skinWeight.x * getBoneMatrix(skinIndex.x);
  if (skinWeight.y > 0.0) skinMatrix += skinWeight.y * getBoneMatrix(skinIndex.y);
  if (skinWeight.z > 0.0) skinMatrix += skinWeight.z * getBoneMatrix(skinIndex.z);
  if (skinWeight.w > 0.0) skinMatrix += skinWeight.w * getBoneMatrix(skinIndex.w);
#endif`
  c.skinnormal_vertex = /* glsl */ `
#ifdef USE_SKINNING
  objectNormal = mat3(skinMatrix) * objectNormal;
#endif`
  c.skinning_vertex = /* glsl */ `
#ifdef USE_SKINNING
  transformed = (skinMatrix * vec4(transformed, 1.0)).xyz;
#endif`
}
