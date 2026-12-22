import React, { useRef, useState } from 'react';
import { count } from '../../../src/briefing.js';

// Outlines follow the symbols used on plant drawings, so engineers can read them at a glance.
const SHAPES = {
  vessel: { w: 46, h: 78, draw: () => <rect x="-23" y="-39" width="46" height="78" rx="20" /> },
  column: { w: 40, h: 130, draw: () => <><rect x="-20" y="-65" width="40" height="130" rx="18" /><path className="inner" d="M-20-30H20M-20-8H20M-20 14H20M-20 36H20" /></> },
  tank: { w: 82, h: 64, draw: () => <path d="M-41 32V-20Q0-42 41-20V32Z" /> },
  pump: { w: 46, h: 46, draw: () => <><circle r="23" /><path className="inner" d="M-12-19L23 0L-12 19" /></> },
  exchanger: { w: 50, h: 50, draw: () => <><circle r="25" /><path className="inner" d="M-25 0H-12L-5-12L5 12L12 0H25" /></> },
  heater: { w: 56, h: 60, draw: () => <path d="M-28 30V-12L-12-30H12L28-12V30Z" /> },
  unit: { w: 62, h: 50, draw: () => <rect x="-31" y="-25" width="62" height="50" rx="4" /> },
};
const shape = (e) => SHAPES[e.kind] || SHAPES.unit;
const labelWidth = (e) => Math.max(e.tag.length * 9, (e.name || '').length * 6.5) + 6;

export default function PlantMap({ plant, status, items, combos, selected, focus, onSelect, arranging, onMove }) {
  const svg = useRef(null);
  const [drag, setDrag] = useState(null);
  const eq = plant.equipment;
  const at = new Map(eq.map((e) => [e.tag, e]));
  const xs = eq.map((e) => e.x);
  const ys = eq.map((e) => e.y);
  const box = { x: Math.min(...xs) - 80, y: Math.min(...ys) - 90, r: Math.max(...xs) + 80, b: Math.max(...ys) + 110 };
  const [held, setHeld] = useState(null);
  const b = held || box;

  // Combinations arrive worst first, so the first match is the one to show.
  const hot = (a, c) => combos.find((x) => x.where.length === 2 && x.where.includes(a) && x.where.includes(c))?.level;
  const point = (ev) => {
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.current.getScreenCTM().inverse());
    return { x: Math.round(p.x / 10) * 10, y: Math.round(p.y / 10) * 10 };
  };

  return (
    <svg ref={svg} className={`map ${arranging ? 'arranging' : ''}`} viewBox={`${b.x} ${b.y} ${b.r - b.x} ${b.b - b.y}`} role="group" aria-label="Plant map"
      onPointerMove={(ev) => drag && onMove(drag, point(ev))} onPointerUp={() => { setDrag(null); setHeld(null); }}>
      <defs>
        <pattern id="tape" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="12" /></pattern>
      </defs>
      {plant.links.map(([p, q]) => {
        const s = at.get(p); const t = at.get(q);
        if (!s || !t) return null;
        const mid = (s.x + t.x) / 2;
        return <path key={`${p}|${q}`} className={`pipe ${hot(p, q) ? `hot ${hot(p, q)}` : ''}`} d={s.y === t.y ? `M${s.x} ${s.y}H${t.x}` : s.x === t.x ? `M${s.x} ${s.y}V${t.y}` : `M${s.x} ${s.y}H${mid}V${t.y}H${t.x}`} />;
      })}
      {eq.map((e) => {
        const g = shape(e);
        const st = status[e.tag];
        const tags = items.filter((i) => i.status === 'active' && i.equipment === e.tag);
        const dim = focus && !focus.includes(e.tag);
        const label = `${e.tag}${e.name ? `, ${e.name}` : ''}. ${count(tags.length, 'temporary change')}.${st?.level ? ` ${st.level} combination.` : ''}`;
        return (
          <g key={e.tag} transform={`translate(${e.x} ${e.y})`} className={`unit ${st?.level || ''} ${selected === e.tag ? 'selected' : ''} ${dim ? 'dim' : ''}`}
            role="button" tabIndex={0} aria-label={label} aria-pressed={selected === e.tag}
            onClick={() => !arranging && onSelect(selected === e.tag ? null : e.tag)}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); if (!arranging) onSelect(selected === e.tag ? null : e.tag); }
              const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[ev.key];
              if (arranging && step) { ev.preventDefault(); onMove(e.tag, { x: e.x + step[0], y: e.y + step[1] }); }
            }}
            onPointerDown={(ev) => { if (arranging) { ev.preventDefault(); svg.current.setPointerCapture(ev.pointerId); setHeld(box); setDrag(e.tag); } }}>
            {st?.level === 'critical' && <rect className="tape" x={-g.w / 2 - 13} y={-g.h / 2 - 13} width={g.w + 26} height={g.h + 26} rx="8" />}
            <g className="symbol">{g.draw()}</g>
            {/* Keeps pipes from running through the label. */}
            <rect className="label-back" x={-labelWidth(e) / 2} y={g.h / 2 + 8} width={labelWidth(e)} height={e.name ? 34 : 19} />
            <text className="tag-name" y={g.h / 2 + 22} textAnchor="middle">{e.tag}</text>
            {e.name && <text className="tag-desc" y={g.h / 2 + 37} textAnchor="middle">{e.name}</text>}
            {tags.map((i, n) => (
              <g key={i.id} className={`hang ${i.state}`} transform={`translate(${g.w / 2 - 2 + n * 15} ${-g.h / 2 + 2})`}>
                <path d="M0-9V-2" /><path className="card" d="M-6 2L0-4L6 2V18H-6Z" /><circle r="1.4" cy="3" />
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
