import React, { useEffect, useRef, useState, Suspense } from 'react';
import { Canvas, useFrame, useLoader } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Grid, Html } from '@react-three/drei';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader';
import { VRMLoaderPlugin, VRM, VRMHumanBoneName } from '@pixiv/three-vrm';
import * as THREE from 'three';
import { Emotion } from '../types';

// Local VRM URL
const LOCAL_VRM_URL = '/v-9.vrm';

interface AvatarProps {
  currentEmotion: Emotion;
  vrmUrl?: string;
  isSpeaking: boolean;
}

const Model: React.FC<{ 
  url: string; 
  emotion: Emotion; 
  isSpeaking: boolean;
  onLoaded: (vrm: VRM) => void; 
}> = ({ url, emotion, isSpeaking, onLoaded }) => {
  
  const gltf = useLoader(GLTFLoader, url, (loader) => {
    loader.crossOrigin = 'anonymous';
    loader.register((parser) => {
      return new VRMLoaderPlugin(parser);
    });
  });

  const [vrm, setVrm] = useState<VRM | null>(null);

  useEffect(() => {
    const vrmInstance = gltf.userData.vrm as VRM;
    if (vrmInstance) {
      setVrm(vrmInstance);
      onLoaded(vrmInstance);
      
      // Rotate to face front
      vrmInstance.scene.rotation.y = Math.PI; 
      
      // Basic cleanup/optimization
      vrmInstance.scene.traverse((obj) => {
          obj.frustumCulled = false;
      });
    }
  }, [gltf, onLoaded]);

  // Animation Frame
  useFrame((state, delta) => {
    if (!vrm) return;

    const t = state.clock.elapsedTime;

    // 1. Idle Animations (Breathing, Head tracking, Body Sway)
    if (vrm.humanoid) {
        // A. Breathing (Chest/Spine)
        const spine = vrm.humanoid.getNormalizedBoneNode(VRMHumanBoneName.Spine);
        if (spine) {
            const breath = Math.sin(t * 1.5) * 0.02;
            spine.rotation.x = breath; 
            spine.rotation.y = Math.sin(t * 0.5) * 0.03;
        }

        // B. Head Tracking (Look at mouse)
        const head = vrm.humanoid.getNormalizedBoneNode(VRMHumanBoneName.Head);
        if (head) {
             const lookTargetX = -state.mouse.x * 0.4;
             const lookTargetY = -state.mouse.y * 0.2;
             
             const dampSpeed = 5;
             head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, lookTargetX, delta * dampSpeed);
             head.rotation.x = THREE.MathUtils.lerp(head.rotation.x, lookTargetY, delta * dampSpeed);
        }

        // C. Arms Relaxed Sway
        const leftArm = vrm.humanoid.getNormalizedBoneNode(VRMHumanBoneName.LeftUpperArm);
        const rightArm = vrm.humanoid.getNormalizedBoneNode(VRMHumanBoneName.RightUpperArm);
        
        if (leftArm && rightArm) {
             const armSway = Math.sin(t * 2) * 0.05;
             leftArm.rotation.z = -0.8 + armSway; 
             rightArm.rotation.z = 0.8  - armSway;
        }
    }

    // 2. Handle Expressions (Smooth transition)
    if (vrm.expressionManager) {
      // Available expressions for v-9.vrm
      const allExpressions = [
        "aa", "angry", "blink", "blinkLeft", "blinkRight", "ee", 
        "happy", "ih", "lookDown", "lookLeft", "lookRight", "lookUp", 
        "neutral", "oh", "ou", "relaxed", "sad", "surprised"
      ];

      const targetExpression = mapEmotionToExpression(emotion);

      // Reset all expressions except target
      allExpressions.forEach((expr) => {
        const currentWeight = vrm.expressionManager!.getValue(expr) || 0;
        const targetWeight = expr === targetExpression ? 1.0 : 0.0;
        const nextWeight = THREE.MathUtils.lerp(currentWeight, targetWeight, 5 * delta);
        vrm.expressionManager!.setValue(expr, nextWeight);
      });

      // 3. Lip Sync (Simple simulation based on isSpeaking)
      if (isSpeaking) {
        const lipTime = t * 20;
        const lipCycle = lipTime % 4;
        
        // Cycle through different mouth shapes
        if (lipCycle < 1) {
          const blend = Math.sin((lipCycle / 1) * Math.PI) * 0.6;
          vrm.expressionManager.setValue("aa", blend);
        } else if (lipCycle < 2) {
          const blend = Math.sin(((lipCycle - 1) / 1) * Math.PI) * 0.5;
          vrm.expressionManager.setValue("ee", blend);
        } else if (lipCycle < 3) {
          const blend = Math.sin(((lipCycle - 2) / 1) * Math.PI) * 0.4;
          vrm.expressionManager.setValue("oh", blend);
        } else {
          const blend = Math.sin(((lipCycle - 3) / 1) * Math.PI) * 0.5;
          vrm.expressionManager.setValue("ou", blend);
        }
      } else {
        // Smoothly close mouth
        const lipShapes = ["aa", "ee", "ih", "oh", "ou"];
        lipShapes.forEach(shape => {
          const current = vrm.expressionManager!.getValue(shape) || 0;
          vrm.expressionManager!.setValue(shape, THREE.MathUtils.lerp(current, 0, 10 * delta));
        });
      }
      
      // 4. Blinking (Auto)
      const blinkFrequency = 3;
      const blinkDuration = 0.2;
      const blinkTimer = t % blinkFrequency;
      if (blinkTimer < blinkDuration) {
          vrm.expressionManager.setValue("blink", Math.sin((blinkTimer / blinkDuration) * Math.PI));
      } else {
           vrm.expressionManager.setValue("blink", 0);
      }
    }

    // 5. Update VRM Physics/SpringBone
    vrm.update(delta);
    
    // 6. Base Scene Position (Floating/Breathing effect)
    const float = Math.sin(t) * 0.005;
    vrm.scene.position.y = -1 + float; 
    
    // 7. Base Rotation
    const mouseX = (state.mouse.x * Math.PI) / 6;
    vrm.scene.rotation.y = Math.PI + mouseX * 0.05;
  });

  return <primitive object={gltf.scene} position={[0, -1, 0]} />;
};

// Helper to map our App Emotion to custom VRM expressions
const mapEmotionToExpression = (emotion: Emotion): string => {
  switch (emotion) {
    case Emotion.Happy: return "happy";
    case Emotion.Sad: return "sad";
    case Emotion.Angry: return "angry";
    case Emotion.Surprised: return "surprised";
    case Emotion.Relaxed: return "relaxed";
    case Emotion.Fun: return "happy";
    case Emotion.Neutral: 
    default:
        return "neutral";
  }
};

const LoadingSpinner = () => (
    <Html center>
        <div className="flex flex-col items-center justify-center space-y-2">
            <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-white font-medium text-sm shadow-black drop-shadow-md">Loading Avatar...</p>
        </div>
    </Html>
);

export const Avatar: React.FC<AvatarProps> = ({ currentEmotion, vrmUrl, isSpeaking }) => {
  const [activeUrl, setActiveUrl] = useState<string>(LOCAL_VRM_URL);

  useEffect(() => {
    if (vrmUrl) {
      setActiveUrl(vrmUrl);
    }
  }, [vrmUrl]);

  return (
    <div className="w-full h-full relative bg-gradient-to-b from-gray-900 to-gray-800 rounded-lg overflow-hidden shadow-2xl border border-gray-700">
      <Canvas shadows dpr={[1, 2]}>
        <PerspectiveCamera makeDefault position={[0,1.4, -2]} fov={40} />
        <ambientLight intensity={0.8} />
        <directionalLight 
            position={[2, 5, 5]} 
            intensity={1.5} 
            castShadow 
            shadow-bias={-0.001}
        />
        <pointLight position={[-2, 1, 2]} intensity={0.5} />
        
        <Suspense fallback={<LoadingSpinner />}>
          <Model 
            url={activeUrl} 
            emotion={currentEmotion} 
            isSpeaking={isSpeaking}
            onLoaded={(v) => console.log('VRM Loaded', v)}
          />
        </Suspense>
        
        <OrbitControls 
            target={[0, 0, 0]} 
            minDistance={1} 
            maxDistance={5} 
            enablePan={false}
            maxPolarAngle={Math.PI / 2}
        />
        <Grid position={[0, -1, 0]} args={[10, 10]} cellSize={0.5} cellThickness={0.5} sectionThickness={1} fadeDistance={5} sectionColor="#4f46e5" cellColor="#312e81" />
      </Canvas>
      
      <div className="absolute bottom-4 left-4 bg-black/50 backdrop-blur-sm px-3 py-1 rounded-full border border-white/10 text-xs text-white/80 pointer-events-none">
          Emotion: <span className="text-blue-400 font-bold uppercase">{currentEmotion}</span>
      </div>
    </div>
  );
};