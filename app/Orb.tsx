'use client';
import { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { buildCapsule } from './capsule';
import { Pause, Play, Rotate3D } from 'lucide-react';

export default function Orb({
  opened = false,
  compact = false,
  paused = false,
  variant = 0,
}: {
  opened?: boolean;
  compact?: boolean;
  paused?: boolean;
  variant?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [still, setStill] = useState(false);

  const state = useRef({ opened, paused, still, variant });
  const update = useRef<() => void>(() => {});
  useEffect(() => {
    state.current = { opened, paused, still, variant };
    update.current();
  }, [opened, paused, still, variant]);
  useEffect(() => {
    const el = host.current!;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    function onMotion() {
      setStill(mq.matches);
    }
    onMotion();
    const canvas = document.createElement('canvas');
    let renderer: T.WebGLRenderer;
    try {
      const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
      if (!context) return;
      renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    } catch {
      return;
    }
    const model = buildCapsule();
    const camera = new T.PerspectiveCamera(27, 1, 0.05, 60);
    renderer.setPixelRatio(T.MathUtils.clamp(window.devicePixelRatio, 1.5, compact ? 1.5 : 2));
    el.appendChild(canvas);
    const abort = new AbortController();
    const options = { signal: abort.signal };
    let inView = true,
      frame = 0,
      lost = false,
      time = 0,
      last = 0,
      progress = 0;
    let x = 0,
      y = 0,
      spin = 0,
      tilt = 0,
      drag = false;
    function draw(ms: number) {
      frame = 0;
      if (!inView || document.hidden || state.current.paused || lost) return;
      const dt = last ? Math.min(0.06, (ms - last) / 1000) : 0;
      last = ms;
      const { still, opened } = state.current;
      if (!still && !drag) time += dt;
      const target = opened ? 1 : 0;
      progress = still ? target : T.MathUtils.clamp(progress + (opened ? 1 : -1) * dt * 1.05, 0, 1);
      if (!drag && !still) {
        spin *= Math.exp(-dt * 3);
        tilt *= Math.exp(-dt * 4);
      }
      const eased = progress * progress * (3 - 2 * progress);
      model.setVariant(state.current.variant);
      model.animate(time, eased, spin, tilt);
      renderer.render(model.scene, camera);
      if (!still && !drag) frame = requestAnimationFrame(draw);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    function size() {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.position.z = Math.max(compact ? 7.95 : 7.48, (compact ? 10.9 : 9.75) / camera.aspect);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      schedule();
    }
    const resize = new ResizeObserver(size);
    resize.observe(el);
    const vis = new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
      schedule();
    });
    vis.observe(el);
    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        lost = true;
        setReady(false);
      },
      options,
    );
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        lost = false;
        size();
        setReady(true);
      },
      options,
    );
    document.addEventListener('visibilitychange', schedule, options);
    mq.addEventListener('change', onMotion, options);
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        x = e.clientX;
        y = e.clientY;
        drag = true;
        canvas.setPointerCapture(e.pointerId);
      },
      options,
    );
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (!drag) return;
        spin = T.MathUtils.clamp(spin + (e.clientX - x) * 0.012, -2.95, 2.95);
        tilt = T.MathUtils.clamp(tilt + (e.clientY - y) * 0.011, -1, 1);
        x = e.clientX;
        y = e.clientY;
        schedule();
      },
      options,
    );
    canvas.addEventListener(
      'lostpointercapture',
      () => {
        drag = false;
        if (state.current.still) spin = tilt = 0;
        schedule();
      },
      options,
    );
    el.addEventListener(
      'keydown',
      (e) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) return;
        e.preventDefault();
        spin = e.key === 'Home' ? 0 : spin + (e.key === 'ArrowRight' ? 0.52 : -0.52);

        schedule();
      },
      options,
    );
    update.current = schedule;
    size();
    setReady(true);
    return () => {
      update.current = () => {};
      abort.abort();
      resize.disconnect();
      vis.disconnect();
      cancelAnimationFrame(frame);
      model.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [compact]);
  return (
    <div
      className={
        'scene' + (compact ? ' compact' : '') + (ready ? ' ready' : '') + (opened ? ' split' : '')
      }
    >
      <div
        className="orb"
        ref={host}
        role="img"
        tabIndex={ready ? 0 : undefined}
        aria-label={!ready ? '타임캡슐' : '3D 타임캡슐. 드래그하거나 좌우 방향키로 회전'}
      />
      {ready && (
        <div className="motion">
          {!compact && (
            <span>
              <Rotate3D size={15} /> 드래그하여 회전
            </span>
          )}
          <button
            type="button"
            aria-label={still ? '애니메이션 재생' : '애니메이션 일시정지'}
            onClick={() => setStill((v) => !v)}
          >
            {still ? <Play size={13} /> : <Pause size={13} />}
          </button>
        </div>
      )}
    </div>
  );
}
