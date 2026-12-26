import React, { useEffect, useRef } from 'react';
import { buildScene, SceneSpec, Showroom } from '../character/scenes';
import { getStudio } from '../character/studio';
import { useMatch } from './shared';

/** Plays a short 3D scene. A new `id` starts it again. */
export function Theater({ spec, id, sky, free, className = '' }: { spec: SceneSpec; id: string; sky: string; free?: boolean; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const { session } = useMatch();
  useEffect(() => {
    try {
      const studio = getStudio();
      studio.pace = free ? () => 1 : () => session.rate;
      const stop = studio.show(host.current!, buildScene(spec));
      return () => { stop(); studio.pace = () => 1; };
    } catch (error) {
      // No WebGL left: the card still says what happened.
      console.warn(error);
    }
  }, [id]);
  return <div ref={host} className={`theater sky-${sky} ${className}`} aria-hidden="true" />;
}

export type Part = Parameters<Showroom['look']>[0];

/** A character on a turntable. Drag to turn. */
export function Model({ look, part = 'all', className = '' }: { look: string; part?: Part; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const room = useRef<Showroom | null>(null);
  const drag = useRef<number | null>(null);
  useEffect(() => {
    try {
      room.current = new Showroom(look);
      return getStudio().show(host.current!, room.current);
    } catch (error) {
      console.warn(error);
    }
  }, []);
  useEffect(() => room.current?.who.wear(look), [look]);
  useEffect(() => room.current?.look(part), [part]);
  return (
    <div ref={host} className={`model ${className}`}
      onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (drag.current === null || !room.current) return; room.current.yaw += (e.clientX - drag.current) * 0.013; drag.current = e.clientX; }}
      onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)} />
  );
}
