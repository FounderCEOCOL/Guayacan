/**
 * Medellín from across the valley, drawn from a small random sequence: brick
 * houses climbing the slope, a Metrocable line and a guayacán in bloom.
 */
const W = 900;
const H = 1000;
const BRICKS = ["#a4492b", "#bb5a35", "#8c3b24", "#c97547", "#d9b48c"];

function sequence(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** Height of the ground at x, for each row of houses from back to front. */
const ground = (row: number, x: number) => 470 + row * 62 - Math.sin((x / W) * 2.4 + 0.35) * (120 - row * 9) + Math.sin(x / 90 + row * 1.7) * 7;

const n = (value: number) => Math.round(value * 10) / 10;

function buildRow(row: number) {
  const random = sequence(97 + row * 131);
  const scale = 0.62 + row * 0.115;
  const walls = BRICKS.map(() => "");
  let roofs = "";
  let lit = "";
  let dark = "";
  let x = -20 - random() * 30;
  while (x < W + 20) {
    const width = (34 + random() * 26) * scale;
    const floors = 1 + Math.floor(random() * 2.7);
    const floorHeight = 24 * scale;
    const top = ground(row, x + width / 2) - floors * floorHeight;
    walls[Math.floor(random() * BRICKS.length)] += `M${n(x)} ${n(top)}h${n(width)}V${n(top + floors * floorHeight + 46)}h${n(-width)}z`;
    roofs += `M${n(x - 2 * scale)} ${n(top - 3.5 * scale)}h${n(width + 4 * scale)}v${n(3.5 * scale)}h${n(-width - 4 * scale)}z`;
    const windows = Math.max(1, Math.floor(width / (15 * scale)));
    const gap = width / windows;
    for (let floor = 0; floor < floors; floor += 1) {
      for (let i = 0; i < windows; i += 1) {
        const wx = x + gap * i + gap / 2 - 3.2 * scale;
        const wy = top + floor * floorHeight + 7 * scale;
        const window = `M${n(wx)} ${n(wy)}h${n(6.4 * scale)}v${n(9 * scale)}h${n(-6.4 * scale)}z`;
        if (random() < 0.56) lit += window;
        else dark += window;
      }
    }
    x += width + (random() < 0.16 ? 20 * scale : random() * 3);
  }
  return { walls, roofs, lit, dark };
}

const rows = Array.from({ length: 7 }, (_, row) => buildRow(row));

const CABLE = { x1: -40, y1: 610, x2: 940, y2: 262 };
const cableY = (x: number) => CABLE.y1 + ((x - CABLE.x1) / (CABLE.x2 - CABLE.x1)) * (CABLE.y2 - CABLE.y1);
const CABINS = [0, 1, 2, 3, 4];
const CABIN_GAP = (CABLE.x2 - CABLE.x1) / CABINS.length;

const blossom = (() => {
  const random = sequence(4242);
  return Array.from({ length: 46 }, () => {
    const angle = random() * Math.PI * 2;
    const reach = Math.sqrt(random());
    return { x: n(716 + Math.cos(angle) * reach * 128), y: n(664 + Math.sin(angle) * reach * 88), r: n(20 + random() * 22), light: random() < 0.4 };
  });
})();

export function Hillside({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" className={className} role="img" aria-label="Ladera de Medellín al anochecer, con casas de ladrillo, el Metrocable y un guayacán florecido">
      <defs>
        <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b2a3a" />
          <stop offset=".17" stopColor="#2b5566" />
          <stop offset=".29" stopColor="#d08a5c" />
          <stop offset=".39" stopColor="#f3c98b" />
        </linearGradient>
        <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d463f" stopOpacity="0" />
          <stop offset=".25" stopColor="#1d463f" stopOpacity=".1" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#dusk)" />
      <path d="M0 430 90 380 210 330 330 372 450 300 560 338 690 262 800 310 900 270V700H0z" fill="#2c5a5c" />
      <path d="M0 470 130 420 260 440 400 372 520 410 640 344 780 392 900 340V760H0z" fill="#1d463f" />
      {rows.map((row, index) => (
        <g key={index}>
          <path d={`M0 ${n(ground(index, 0) - 8)} ${Array.from({ length: 19 }, (_, i) => `L${i * 50} ${n(ground(index, i * 50) - 8)}`).join(" ")}V${H}H0z`} fill={index % 2 ? "#17443a" : "#123a30"} />
          {row.walls.map((d, shade) => (
            <path key={shade} d={d} fill={BRICKS[shade]} />
          ))}
          <path d={row.roofs} fill="#3a2a26" />
          <path d={row.dark} fill="#40211a" />
          <path d={row.lit} fill="#ffd873" />
          {/* Distance haze: the far rows sink into the dusk. */}
          {index < rows.length - 1 && <rect y={260} width={W} height={H - 260} fill="url(#haze)" />}
        </g>
      ))}
      <line {...CABLE} stroke="#0a211c" strokeWidth="2.5" />
      <g>
        {[190, 640].map((x) => (
          <path key={x} d={`M${x - 5} ${n(cableY(x) + 240)}L${x - 2} ${n(cableY(x) - 6)}h4l3 246z M${x - 17} ${n(cableY(x) - 6)}h34v4h-34z`} fill="#0a211c" />
        ))}
      </g>
      {CABINS.map((i) => {
        const x = CABLE.x1 + CABIN_GAP * i;
        const style = { "--dx": `${n(CABIN_GAP)}px`, "--dy": `${n(((CABLE.y2 - CABLE.y1) / (CABLE.x2 - CABLE.x1)) * CABIN_GAP)}px`, animation: "cabin 16s linear infinite" } as React.CSSProperties;
        return (
          <g key={i} style={style}>
            <path d={`M${n(x)} ${n(cableY(x))}v13`} stroke="#0a211c" strokeWidth="2.5" />
            <rect x={n(x - 15)} y={n(cableY(x) + 12)} width="30" height="25" rx="6" fill="#f4f6f2" />
            <rect x={n(x - 11)} y={n(cableY(x) + 16)} width="22" height="10" rx="2.5" fill="#1d5a6e" />
          </g>
        );
      })}
      <path d={`M0 872Q300 822 560 856T900 826V${H}H0z`} fill="#0b2a20" />
      <path d="M706 925c6-60 4-110-6-160l-46-52 6-5 44 40 6-66 9 1 1 66 40-46 6 5-42 60c-6 52-6 100 4 157z" fill="#2a1a14" />
      {blossom.map((flower, i) => (
        <circle key={i} cx={flower.x} cy={flower.y} r={flower.r} fill={flower.light ? "#ffdf5e" : "#f5c518"} />
      ))}
      {blossom.slice(0, 22).map((flower, i) => (
        <ellipse key={i} cx={n(560 + ((flower.x * 7) % 310))} cy={n(914 + ((flower.y * 3) % 46))} rx="5" ry="2.4" fill="#f5c518" />
      ))}
    </svg>
  );
}
