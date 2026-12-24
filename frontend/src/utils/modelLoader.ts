// @ts-ignore
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
// @ts-ignore
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader';

// Inline type — avoids importing from three/examples/jsm which has no bundled declarations
interface GLTF {
    scene: import('three').Group;
    scenes: import('three').Group[];
    animations: import('three').AnimationClip[];
    asset: Record<string, unknown>;
}

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('/draco/');

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

const glbCache = new Map<string, Promise<GLTF>>();

export function loadGLB(url: string, onProgress?: (progress: number) => void): Promise<GLTF> {
    if (glbCache.has(url)) {
        return glbCache.get(url)!;
    }

    const promise = new Promise<GLTF>((resolve, reject) => {
        gltfLoader.load(
            url,
            (gltf: GLTF) => {
                resolve(gltf);
            },
            (event: ProgressEvent) => {
                if (event.lengthComputable && onProgress) {
                    onProgress((event.loaded / event.total) * 100);
                }
            },
            (error: unknown) => {
                glbCache.delete(url); // never cache failures
                reject(error);
            }
        );
    });

    glbCache.set(url, promise);
    return promise;
}

export function prefetchGLB(url: string): void {
    loadGLB(url).catch(() => { });
}
