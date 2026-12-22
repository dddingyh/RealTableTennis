// Everything the art looks need beyond the three.js core, bundled once into vendor/three/extras.js (see tools/vendor.sh)
export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
export { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
export { Reflector } from 'three/examples/jsm/objects/Reflector.js';
export { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
export { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
export { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
export { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
export { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
export { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
export { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
