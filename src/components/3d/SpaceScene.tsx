'use client';
import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { ChainedBox } from './ChainedBox';

interface SpaceSceneProps {
  isOpening?: boolean;
  isShaking?: boolean;
  boxScale?: number;
}

export function SpaceScene({ isOpening = false, isShaking = false, boxScale = 1 }: SpaceSceneProps) {
  return (
    <Canvas
      style={{ width: '100%', height: '100%', background: 'transparent' }}
      camera={{ position: [0, 0, 4.5], fov: 55 }}
    >
      <ambientLight intensity={0.35} />
      <directionalLight position={[3, 4, 3]} intensity={0.9} />
      <directionalLight position={[-3, -2, -3]} intensity={0.15} />
      <Suspense fallback={null}>
        <ChainedBox isOpening={isOpening} isShaking={isShaking} scale={boxScale} />
      </Suspense>
    </Canvas>
  );
}
