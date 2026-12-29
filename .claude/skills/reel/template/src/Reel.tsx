import { AbsoluteFill, Html5Audio, Series, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

export const FPS = 30;
export type Scene = {
  type: "title" | "list" | "stat" | "flow" | "compare";
  say: string;
  seconds: number;
  audio?: string;
  words?: { text: string; start: number; end: number }[];
  heading?: string;
  items?: string[];
  value?: number;
  suffix?: string;
  left?: string;
  right?: string;
};
export type ReelProps = { scenes: Scene[]; accent?: string };

export const sceneFrames = (s: Scene) => Math.ceil(s.seconds * FPS);

const useEnter = (delay = 0) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 16 } });
  return { opacity: p, transform: `translateY(${(1 - p) * 60}px)` };
};

const Pop = ({ delay = 0, style, children }: { delay?: number; style?: React.CSSProperties; children: React.ReactNode }) => (
  <div style={{ ...style, ...useEnter(delay) }}>{children}</div>
);

const card: React.CSSProperties = {
  background: "#171B26",
  border: "2px solid #2A3040",
  borderRadius: 32,
  padding: "34px 40px",
  fontSize: 52,
  fontWeight: 600,
};

const Body = ({ scene, accent }: { scene: Scene; accent: string }) => {
  const frame = useCurrentFrame();
  const total = sceneFrames(scene);
  // Items arrive across the first two thirds of the scene.
  const at = (i: number, n: number) => 8 + Math.round((i * total * 0.66) / Math.max(n, 1));
  const items = scene.items ?? [];

  if (scene.type === "list")
    return (
      <>
        {items.map((item, i) => (
          <Pop key={i} delay={at(i, items.length)} style={{ ...card, display: "flex", gap: 30 }}>
            <span style={{ color: accent }}>{i + 1}</span>
            {item}
          </Pop>
        ))}
      </>
    );
  if (scene.type === "flow")
    return (
      <>
        {items.map((item, i) => (
          <Pop key={i} delay={at(i, items.length)} style={{ textAlign: "center" }}>
            {i > 0 && <div style={{ fontSize: 56, color: accent, marginBottom: 20 }}>↓</div>}
            <div style={card}>{item}</div>
          </Pop>
        ))}
      </>
    );
  if (scene.type === "stat") {
    const shown = interpolate(frame, [0, Math.min(45, total)], [0, scene.value ?? 0], { extrapolateRight: "clamp" });
    const places = String(scene.value ?? 0).split(".")[1]?.length ?? 0;
    return (
      <div style={{ fontSize: 220, fontWeight: 800, color: accent, textAlign: "center" }}>
        {shown.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places })}
        {scene.suffix}
      </div>
    );
  }
  if (scene.type === "compare")
    return (
      <>
        <Pop delay={8} style={{ ...card, textAlign: "center", opacity: 0.7 }}>{scene.left}</Pop>
        <Pop delay={Math.round(total * 0.45)} style={{ ...card, textAlign: "center", borderColor: accent, color: accent }}>
          {scene.right}
        </Pop>
      </>
    );
  return <Pop delay={6} style={{ height: 12, width: 220, background: accent, borderRadius: 6, alignSelf: "center" }}>{null}</Pop>;
};

// A few words at a time. Uses real word timings if given, else each word's share of the characters.
const Captions = ({ scene, accent }: { scene: Scene; accent: string }) => {
  const frame = useCurrentFrame();
  const words = scene.words?.map((w) => w.text) ?? scene.say.trim().split(/\s+/);
  const length = words.reduce((n, w) => n + w.length + 1, 0);
  const spot = (frame / sceneFrames(scene)) * length;
  let current = 0;
  if (scene.words) {
    while (current < words.length - 1 && scene.words[current + 1].start <= frame / FPS) current++;
  } else {
    for (let seen = 0; current < words.length - 1; current++) {
      seen += words[current].length + 1;
      if (seen > spot) break;
    }
  }
  const start = current - (current % 3);
  return (
    <div style={{ position: "absolute", left: 90, right: 150, bottom: 460, textAlign: "center", fontSize: 62, fontWeight: 800, textShadow: "0 4px 20px #000" }}>
      {words.slice(start, start + 3).map((w, i) => (
        <span key={i} style={{ color: start + i === current ? accent : "#fff" }}>{w} </span>
      ))}
    </div>
  );
};

const SceneView = ({ scene, accent }: { scene: Scene; accent: string }) => (
  <AbsoluteFill>
    {scene.audio && <Html5Audio src={staticFile(scene.audio)} />}
    <div style={{ position: "absolute", left: 90, right: 150, top: 240, bottom: 640, display: "flex", flexDirection: "column", justifyContent: "center", gap: 28 }}>
      <Pop style={{ fontSize: scene.type === "title" ? 112 : 80, fontWeight: 800, lineHeight: 1.08, textAlign: "center", marginBottom: 30 }}>
        {scene.heading}
      </Pop>
      <Body scene={scene} accent={accent} />
    </div>
    <Captions scene={scene} accent={accent} />
  </AbsoluteFill>
);

export const Reel = ({ scenes, accent = "#7CF2C3" }: ReelProps) => (
  <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 30%, #161C2C, #0B0D12 70%)", color: "#F4F5F7", fontFamily: "Inter, 'Helvetica Neue', Arial, sans-serif" }}>
    <Series>
      {scenes.map((scene, i) => (
        <Series.Sequence key={i} durationInFrames={sceneFrames(scene)}>
          <SceneView scene={scene} accent={accent} />
        </Series.Sequence>
      ))}
    </Series>
  </AbsoluteFill>
);
