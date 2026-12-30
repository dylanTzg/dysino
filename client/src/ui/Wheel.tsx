import { memo, useEffect, useRef } from "react";
import { wheel, spinMs, pocketColor } from "@blackjack/shared";

const step = 360 / wheel.length;
const colors = { green: "#087151", red: "#c2283b", black: "#15202a" };
const radius = 158;
const width = Math.tan(Math.PI / wheel.length);
const path = (r: number, R: number) =>
  `M${-r * width} ${-r} L${-R * width} ${-R} H${R * width} L${r * width} ${-r} Z`;

interface Props {
  result?: number;
  spinEnd?: number;
  previous?: number;
}

export const Wheel = memo(function Wheel({ result = -1, spinEnd = 0, previous = -1 }: Props) {
  const rotor = useRef<SVGGElement>(null);
  const ball = useRef<SVGGElement>(null);
  useEffect(() => {
    let frame = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = previous < 0 ? 0 : -wheel.indexOf(previous) * step;
    const end = result < 0 ? start : -wheel.indexOf(result) * step;
    const draw = () => {
      const t = spinEnd && !reduced ? Math.max(0, Math.min(1, 1 - (spinEnd - Date.now()) / spinMs)) : 1;
      const progress = 1 - (1 - t) ** 3;
      const angle = start + (end - start + 1080) * progress;
      const drop = Math.max(0, (t - 0.56) / 0.44);
      const distance = radius + 62 * (1 - drop) + Math.sin(drop * Math.PI * 7) * (1 - drop) * 9;
      rotor.current?.setAttribute("transform", `rotate(${angle})`);
      ball.current?.setAttribute(
        "transform",
        `rotate(${2160 * (1 - t) ** 2}) translate(0 ${-distance})`,
      );
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [spinEnd, result, previous]);

  return (
    <svg className="roulette-wheel" viewBox="-255 -255 510 510" aria-hidden="true">
      <defs>
        <linearGradient id="metal" x1="0" x2=".8" y2="1">
          <stop stopColor="#854517" />
          <stop offset=".23" stopColor="#ffde8d" />
          <stop offset=".43" stopColor="#a8611d" />
          <stop offset=".7" stopColor="#ffeca8" />
          <stop offset="1" stopColor="#ad702a" />
        </linearGradient>
        <radialGradient id="wood">
          <stop stopColor="#6d2c19" />
          <stop offset=".66" stopColor="#311510" />
          <stop offset=".87" stopColor="#180f0d" />
          <stop offset=".92" stopColor="#9b5031" />
          <stop offset=".96" stopColor="#612819" />
          <stop offset="1" stopColor="#280f0d" />
        </radialGradient>
        <radialGradient id="hub">
          <stop stopColor="#091719" />
          <stop offset=".52" stopColor="#702e1b" />
          <stop offset=".81" stopColor="#ab5530" />
          <stop offset="1" stopColor="#351410" />
        </radialGradient>
        <radialGradient id="pearl" cx=".35" cy=".24" r=".78">
          <stop stopColor="#fff" />
          <stop offset=".58" stopColor="#fff9dc" />
          <stop offset="1" stopColor="#87755a" />
        </radialGradient>
      </defs>
      <circle r="248" fill="url(#wood)" stroke="url(#metal)" strokeWidth="5" />
      {[212, 228, 241].map((r) => (
        <circle key={r} r={r} fill="none" stroke="url(#metal)" strokeWidth={r === 228 ? 4 : 1.6} />
      ))}
      {Array.from({ length: 16 }, (_, i) => (
        <path
          key={i}
          d="M-6 -235L0 -239L6 -235L0 -231Z"
          fill="#ffda87"
          transform={`rotate(${i * 22.5})`}
        />
      ))}
      <g ref={rotor}>
        {wheel.map((n, i) => (
          <g key={n} transform={`rotate(${i * step})`}>
            <path d={path(140, 207)} fill={colors[pocketColor(n)]} stroke="#eac57b" strokeWidth="1.1" />
            <path d={path(141, 173)} fill="#0005" stroke="#eac57b" strokeWidth="2" />
            <text y="-184" fill="#fffbed" fontSize="17" fontWeight="750" textAnchor="middle">
              {n}
            </text>
          </g>
        ))}
        <circle r="139" fill="url(#hub)" stroke="url(#metal)" strokeWidth="6" />
        {[128, 118, 83, 75].map((r) => (
          <circle key={r} r={r} fill="none" stroke="url(#metal)" strokeWidth="2" />
        ))}
        {Array.from({ length: 24 }, (_, i) => (
          <path
            key={i}
            d="M0 -114L6 -100L0 -87L-6 -100Z"
            transform={`rotate(${i * 15})`}
            fill="#f3c271"
          />
        ))}
        <circle r="68" fill="#0c2625" stroke="url(#metal)" strokeWidth="5" />
        {[35, 125, 215, 305].map((a) => (
          <g key={a} transform={`rotate(${a})`}>
            <path d="M-11 0L-5 -81H5L11 0Z" fill="url(#metal)" />
            <circle cy="-79" r="11" fill="url(#metal)" />
          </g>
        ))}
        <circle r="36" fill="url(#metal)" stroke="#4e2715" strokeWidth="3" />
        <circle r="24" fill="#11292a" />
        <text y="10" fontFamily="Georgia,serif" textAnchor="middle" fill="#ffdc8d" fontSize="29">
          D
        </text>
      </g>
      {result >= 0 && (
        <g ref={ball}>
          <circle cx="2" cy="3" r="13" fill="#0008" />
          <circle r="11" fill="url(#pearl)" />
        </g>
      )}
      <path d="M-13 -247H13L0 -219Z" fill="#ffdf91" stroke="#78461c" strokeWidth="2" />
    </svg>
  );
});
