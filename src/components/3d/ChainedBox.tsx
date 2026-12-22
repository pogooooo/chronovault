'use client';
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface ChainedBoxProps {
  isOpening?: boolean;
  isShaking?: boolean;
  scale?: number;
}

export function ChainedBox({ isOpening = false, isShaking = false, scale = 1 }: ChainedBoxProps) {
  const group    = useRef<THREE.Group>(null);
  const openRef  = useRef(0);
  const shakeRef = useRef(0);

  useFrame((state, delta) => {
    if (!group.current) return;
    const t = state.clock.elapsedTime;

    if (isShaking) {
      shakeRef.current += delta * 22;
      group.current.rotation.z = Math.sin(shakeRef.current * Math.PI) * 0.12;
      group.current.rotation.y = t * 0.3;
    } else if (isOpening) {
      shakeRef.current = 0;
      group.current.rotation.z *= 0.9;
      openRef.current = Math.min(1, openRef.current + delta * 0.9);
      const p = openRef.current;
      group.current.rotation.y = p * Math.PI * 4;
      group.current.scale.setScalar(scale * (1 + Math.sin(p * Math.PI) * 0.25));
    } else {
      shakeRef.current = 0;
      group.current.rotation.z *= 0.9;
      group.current.rotation.y = t * 0.35;
      group.current.position.y = Math.sin(t * 0.6) * 0.12;
    }
  });

  return (
    <group ref={group} scale={scale}>
      {/* Body — light mint so it stands out from #091413 */}
      <mesh castShadow>
        <boxGeometry args={[1, 0.75, 1]} />
        <meshStandardMaterial
          color="#B0E4CC"
          metalness={0.05}
          roughness={0.55}
          emissive="#408A71"
          emissiveIntensity={0.12}
        />
      </mesh>
      {/* Lid — slightly darker */}
      <mesh position={[0, 0.43, 0]}>
        <boxGeometry args={[1.04, 0.1, 1.04]} />
        <meshStandardMaterial
          color="#8ecfb4"
          metalness={0.08}
          roughness={0.5}
          emissive="#285A48"
          emissiveIntensity={0.1}
        />
      </mesh>
    </group>
  );
}
