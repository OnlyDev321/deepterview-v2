import { useEffect, useRef, useState } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";

export interface FaceAnalysisResult {
  smileRatio: number;
  headStability: number;
  dominantEmotion: string;
  eyeContact: number; // 0-100
  confidence: number; // 0-100
  anxiety: number; // 0-100
  hasFaceDetection: boolean;
}

const INITIAL_RESULT: FaceAnalysisResult = {
  smileRatio: 0,
  headStability: 100,
  dominantEmotion: "NEUTRAL",
  eyeContact: 100,
  confidence: 50,
  anxiety: 0,
  hasFaceDetection: false,
};

const UI_UPDATE_INTERVAL_MS = 150;

const normalizeEmotionLabel = (emotion: string): string => {
  const upper = emotion.trim().toUpperCase();
  return upper === "SURPRISED" ? "SURPRISE" : upper;
};

// Global cache to prevent multiple downloads and compilations of MediaPipe FaceLandmarker
let globalLandmarker: FaceLandmarker | null = null;
let initPromise: Promise<FaceLandmarker> | null = null;

const getOrInitLandmarker = async (): Promise<FaceLandmarker> => {
  if (globalLandmarker) {
    return globalLandmarker;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm",
    );
    const modelAssetPath =
      "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

    let landmarker: FaceLandmarker;
    try {
      landmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath,
          delegate: "GPU",
        },
        outputFaceBlendshapes: true,
        runningMode: "VIDEO",
      });
    } catch (gpuErr) {
      console.warn("GPU FaceLandmarker init failed, falling back to CPU:", gpuErr);
      landmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath,
          delegate: "CPU",
        },
        outputFaceBlendshapes: true,
        runningMode: "VIDEO",
      });
    }

    globalLandmarker = landmarker;
    return landmarker;
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
};

export const useFaceAnalysis = (
  videoRef: React.RefObject<HTMLVideoElement | null>,
  isActive: boolean = false,
) => {
  const [result, setResult] = useState<FaceAnalysisResult>(INITIAL_RESULT);

  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const previousNosePos = useRef<{ x: number; y: number } | null>(null);
  const stabilityRef = useRef<number>(100);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastEmitTimeRef = useRef<number>(0);
  const wasFaceDetectedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isActive) {
      previousNosePos.current = null;
      stabilityRef.current = 100;
      lastVideoTimeRef.current = -1;
      lastEmitTimeRef.current = 0;
      wasFaceDetectedRef.current = false;
      return;
    }

    let animationFrameId = 0;
    let isMounted = true;

    const startAnalysis = async () => {
      try {
        const landmarker = await getOrInitLandmarker();
        if (!isMounted) return;

        landmarkerRef.current = landmarker;
        setResult(INITIAL_RESULT);

        const predict = () => {
          if (!isMounted) return;

          const video = videoRef.current;
          const activeLandmarker = landmarkerRef.current;

          if (
            video &&
            activeLandmarker &&
            video.readyState >= 2 &&
            video.videoWidth > 0 &&
            video.videoHeight > 0 &&
            video.currentTime !== lastVideoTimeRef.current
          ) {
            lastVideoTimeRef.current = video.currentTime;
            const now = performance.now();

            try {
              const results = activeLandmarker.detectForVideo(video, now);

              if (results.faceBlendshapes && results.faceBlendshapes.length > 0) {
                const shapes = results.faceBlendshapes[0].categories;

                // 1. Smile Ratio
                const smileLeft =
                  shapes.find((s) => s.categoryName === "mouthSmileLeft")?.score || 0;
                const smileRight =
                  shapes.find((s) => s.categoryName === "mouthSmileRight")?.score || 0;
                const currentSmile = Math.round(((smileLeft + smileRight) / 2) * 100);

                // 2. Head Stability (Based on Nose Tip landmark #1)
                let currentStability = stabilityRef.current;
                let eyeContactScore = 100;

                if (results.faceLandmarks && results.faceLandmarks.length > 0) {
                  const landmarks = results.faceLandmarks[0];
                  const nose = landmarks[1]; // Nose tip

                  // --- Stability Calculation ---
                  if (previousNosePos.current) {
                    const dx = nose.x - previousNosePos.current.x;
                    const dy = nose.y - previousNosePos.current.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    const movement = Math.min(distance * 500, 1);
                    const frameStability = (1 - movement) * 100;
                    currentStability = currentStability * 0.9 + frameStability * 0.1;
                    stabilityRef.current = currentStability;
                  }
                  previousNosePos.current = { x: nose.x, y: nose.y };

                  // --- Simple Eye Contact Calculation ---
                  // Based on head rotation (if nose is too far from center of face)
                  const faceLeft = landmarks[234];
                  const faceRight = landmarks[454];
                  const faceWidth = Math.abs(faceRight.x - faceLeft.x);
                  if (faceWidth > 0.001) {
                    const faceCenter = (faceLeft.x + faceRight.x) / 2;
                    const horizontalOffset = Math.abs(nose.x - faceCenter) / faceWidth;
                    eyeContactScore = Math.max(0, 100 - horizontalOffset * 500);
                  }
                } else {
                  previousNosePos.current = null;
                }

                // 3. Dominant Emotion
                const jawOpen =
                  shapes.find((s) => s.categoryName === "jawOpen")?.score || 0;
                const browUp =
                  shapes.find((s) => s.categoryName === "browInnerUp")?.score || 0;
                const eyeBlinkLeft =
                  shapes.find((s) => s.categoryName === "eyeBlinkLeft")?.score || 0;
                const eyeBlinkRight =
                  shapes.find((s) => s.categoryName === "eyeBlinkRight")?.score || 0;

                let emotion = "NEUTRAL";
                if (currentSmile > 30) emotion = "HAPPY";
                else if (jawOpen > 0.2 && browUp > 0.2) emotion = "SURPRISE";
                else if (
                  (shapes.find((s) => s.categoryName === "browDownLeft")?.score || 0) > 0.3
                ) {
                  emotion = "SAD";
                }

                // 4. Derived metrics (Confidence & Anxiety)
                const confidenceScore = Math.round(
                  currentSmile * 0.3 + currentStability * 0.4 + eyeContactScore * 0.3,
                );

                const blinkFactor = eyeBlinkLeft + eyeBlinkRight > 1.2 ? 40 : 0;
                const anxietyScore = Math.round(
                  Math.max(0, 100 - currentStability - eyeContactScore / 2 + blinkFactor),
                );

                const detectionChanged = !wasFaceDetectedRef.current;
                if (
                  detectionChanged ||
                  now - lastEmitTimeRef.current >= UI_UPDATE_INTERVAL_MS
                ) {
                  wasFaceDetectedRef.current = true;
                  lastEmitTimeRef.current = now;
                  setResult({
                    smileRatio: currentSmile,
                    headStability: Math.round(currentStability),
                    dominantEmotion: normalizeEmotionLabel(emotion),
                    eyeContact: Math.round(eyeContactScore),
                    confidence: Math.min(100, confidenceScore),
                    anxiety: Math.min(100, anxietyScore),
                    hasFaceDetection: true,
                  });
                }
              } else {
                previousNosePos.current = null;
                const detectionChanged = wasFaceDetectedRef.current;
                if (
                  detectionChanged ||
                  now - lastEmitTimeRef.current >= UI_UPDATE_INTERVAL_MS
                ) {
                  wasFaceDetectedRef.current = false;
                  lastEmitTimeRef.current = now;
                  setResult((prev) =>
                    prev.hasFaceDetection ? { ...prev, hasFaceDetection: false } : prev,
                  );
                }
              }
            } catch (frameErr) {
              console.warn("FaceLandmarker detectForVideo frame error:", frameErr);
              previousNosePos.current = null;
            }
          }

          animationFrameId = requestAnimationFrame(predict);
        };

        predict();
      } catch (err) {
        console.error("Failed to initialize MediaPipe FaceLandmarker:", err);
      }
    };

    void startAnalysis();

    return () => {
      isMounted = false;
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
      landmarkerRef.current = null;
      previousNosePos.current = null;
      lastVideoTimeRef.current = -1;
      wasFaceDetectedRef.current = false;
    };
  }, [videoRef, isActive]);

  return isActive ? result : INITIAL_RESULT;
};
