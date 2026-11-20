let faceapiModule: typeof import('@vladmandic/face-api') | null = null;
let modelsLoaded = false;

async function getFaceApi() {
  if (typeof window === 'undefined') {
    throw new Error('Face recognition must run in the browser.');
  }
  if (!faceapiModule) {
    faceapiModule = await import('@vladmandic/face-api');
  }
  return faceapiModule;
}

export async function loadFaceRecognitionModels(modelPath = '/models'): Promise<void> {
  if (typeof window === 'undefined' || modelsLoaded) return;

  const faceapi = await getFaceApi();

  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(modelPath),
    faceapi.nets.faceLandmark68Net.loadFromUri(modelPath),
    faceapi.nets.faceRecognitionNet.loadFromUri(modelPath),
  ]);

  modelsLoaded = true;
}

export async function extractFaceDescriptor(
  videoElement: HTMLVideoElement
): Promise<number[] | null> {
  if (typeof window === 'undefined') return null;

  const faceapi = await getFaceApi();

  const detection = await faceapi
    .detectSingleFace(
      videoElement,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })
    )
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) return null;

  return Array.from(detection.descriptor);
}