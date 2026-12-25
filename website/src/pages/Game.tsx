import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type { Mesh } from "three";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { recordGameScore } from "@/lib/tracker";

/** Defense Grid — a 3D learning game for the triad.
 * Attack packets flow toward the core. You have a budget of three node types:
 * SIEM (detect+log, wide radius, no stop), XDR (correlate, narrows + slows),
 * SOAR (contain, stops one packet, must be downstream of an XDR to score well).
 * Score = contained packets − missed − misused automation (unsafe contain of benign). */

type Kind = "SIEM" | "XDR" | "SOAR";
interface Node3 { id: number; kind: Kind; x: number; z: number }
interface Packet { id: number; x: number; z: number; malicious: boolean; speed: number; detected: boolean; correlated: boolean; contained: boolean; counted: boolean }

const LANE_W = 8;
function inRadius(node: Node3, p: Packet, r: number): boolean {
  return Math.abs(node.x - p.x) < r && Math.abs(node.z - p.z) < r;
}

function PacketMesh({ packet }: { packet: Packet }) {
  const ref = useRef<Mesh>(null);
  useFrame(() => {
    if (ref.current) {
      ref.current.position.set(packet.x, 0.6, packet.z);
      ref.current.rotation.y += 0.05;
    }
  });
  const color = packet.contained ? "#57d9a3" : packet.malicious ? "#ff8b8b" : "#8fa5b5";
  return (
    <mesh ref={ref}>
      <octahedronGeometry args={[packet.correlated ? 0.42 : 0.3, 0]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
    </mesh>
  );
}

function NodeMesh({ node, onPick }: { node: Node3; onPick: (id: number) => void }) {
  const color = node.kind === "SIEM" ? "#37dcf2" : node.kind === "XDR" ? "#9cc0ff" : "#ffbc8a";
  return (
    <mesh position={[node.x, 0.7, node.z]} onClick={(e) => { e.stopPropagation(); onPick(node.id); }}>
      <cylinderGeometry args={[0.55, 0.75, 1.1, 24]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} />
    </mesh>
  );
}

function Core() {
  const ref = useRef<Mesh>(null);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt * 0.4; });
  return (
    <mesh ref={ref} position={[0, 0.9, 5.6]}>
      <torusGeometry args={[1.15, 0.32, 16, 48]} />
      <meshStandardMaterial color="#37dcf2" emissive="#37dcf2" emissiveIntensity={0.5} />
    </mesh>
  );
}

export default function Game() {
  const [nodes, setNodes] = useState<Node3[]>([]);
  const [packets, setPackets] = useState<Packet[]>([]);
  const [running, setRunning] = useState(false);
  const [wave, setWave] = useState(0);
  const [credits, setCredits] = useState(6);
  const [score, setScore] = useState({ contained: 0, missed: 0, unsafe: 0 });
  const [status, setStatus] = useState("Place nodes, then start a wave.");
  const nextId = useRef(1);
  const timers = useRef<number[]>([]);

  const clearTimers = () => { timers.current.forEach((t) => window.clearInterval(t)); timers.current = []; };

  useEffect(() => () => clearTimers(), []);

  const startWave = () => {
    clearTimers();
    const w = wave + 1;
    setWave(w);
    setRunning(true);
    setStatus(`Wave ${w}: watch the lanes.`);
    const count = 5 + w * 2;
    let spawned = 0;
    const spawn = window.setInterval(() => {
      if (spawned >= count) { window.clearInterval(spawn); return; }
      spawned += 1;
      const id = nextId.current++;
      const malicious = Math.random() < 0.62;
      setPackets((prev) => [...prev, { id, x: -LANE_W / 2 + Math.random() * LANE_W, z: -6.5, malicious, speed: 0.02 + w * 0.004, detected: false, correlated: false, contained: false, counted: false }]);
    }, 1500);
    timers.current.push(spawn);
  };

  // simulation tick
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => {
      setPackets((prev) => {
        const next: Packet[] = [];
        let contained = 0, missed = 0, unsafe = 0;
        for (let p of prev) {
          if (p.contained) { next.push(p); continue; }
          p = { ...p, z: p.z + p.speed };
          for (const n of nodes) {
            if (n.kind === "SIEM" && inRadius(n, p, 3.4)) p = { ...p, detected: true };
            if (n.kind === "XDR" && inRadius(n, p, 2.4)) p = { ...p, correlated: true };
          }
          for (const n of nodes) {
            if (n.kind === "SOAR" && inRadius(n, p, 1.8)) {
              if (p.correlated) { p = { ...p, contained: true }; contained += 1; }
              else if (p.malicious) { p = { ...p, contained: true }; contained += 1; unsafe += 0; }
              else { p = { ...p, contained: true }; unsafe += 1; } // containing benign traffic = unsafe automation
            }
          }
          if (p.z >= 5.2 && !p.contained) {
            if (p.malicious) missed += 1;
            continue;
          }
          next.push(p);
        }
        if (contained || missed || unsafe) {
          setScore((s) => ({ contained: s.contained + contained, missed: s.missed + missed, unsafe: s.unsafe + unsafe }));
        }
        return next;
      });
    }, 50);
    timers.current.push(tick);
    return () => window.clearInterval(tick);
  }, [running, nodes]);

  // wave end check
  useEffect(() => {
    if (!running || wave === 0) return;
    const done = window.setTimeout(() => {
      setPackets((prev) => {
        if (prev.filter((p) => !p.contained && p.z < 5.2).length === 0 && prev.length > 0) {
          setRunning(false);
          const finalScore = 100 * score.contained - 60 * score.missed - 40 * score.unsafe + wave * 50;
          recordGameScore(Math.max(0, finalScore));
          setStatus(`Wave ${wave} complete — contained ${score.contained}, missed ${score.missed}, unsafe ${score.unsafe}. Node placement lesson: containment without correlation is guesswork.`);
        }
        return prev;
      });
    }, 26000);
    return () => window.clearTimeout(done);
  }, [running, wave, score]);

  const place = (kind: Kind) => {
    if (credits <= 0) { setStatus("No credits left — waves teach trade-offs."); return; }
    const x = -LANE_W / 2 + Math.random() * LANE_W;
    const z = -2.5 + Math.random() * 5;
    setNodes((prev) => [...prev, { id: nextId.current++, kind, x, z }]);
    setCredits((c) => c - 1);
  };

  const reset = () => {
    clearTimers();
    setNodes([]); setPackets([]); setRunning(false); setWave(0); setCredits(6);
    setScore({ contained: 0, missed: 0, unsafe: 0 });
    setStatus("Grid reset. Place nodes, then start a wave.");
  };

  const bestScore = useMemo(() => {
    return Math.max(0, 100 * score.contained - 60 * score.missed - 40 * score.unsafe + wave * 50);
  }, [score, wave]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center gap-3 mb-2">
        <h1 className="text-3xl font-extrabold">Defense Grid — the triad in 3D</h1>
        <Badge variant="mint">wave {wave}</Badge>
        <Badge variant="gray">credits {credits}</Badge>
        <Badge variant="default">score {bestScore}</Badge>
      </div>
      <p className="text-[#9db2c2] text-sm mb-4 max-w-3xl">
        Attack packets (red) and benign traffic (gray) flow toward your core. <strong>SIEM</strong> nodes <em>detect</em> (wide radius),
        <strong> XDR</strong> nodes <em>correlate</em> (grow the signal), and <strong>SOAR</strong> nodes <em>contain</em> — but containing
        benign traffic counts as unsafe automation, and uncorrelated containment is guesswork. Six credits per run: placement is the lesson.
      </p>

      <div className="flex flex-wrap gap-2 mb-4">
        <Button size="sm" variant="secondary" onClick={() => place("SIEM")}>+ SIEM node (detect)</Button>
        <Button size="sm" variant="secondary" onClick={() => place("XDR")}>+ XDR node (correlate)</Button>
        <Button size="sm" variant="secondary" onClick={() => place("SOAR")}>+ SOAR node (contain)</Button>
        <Button size="sm" onClick={startWave} disabled={running}>Start wave {wave + 1}</Button>
        <Button size="sm" variant="danger" onClick={reset}>Reset grid</Button>
        <span className="text-sm text-[#ffb45c] self-center">{status}</span>
      </div>

      <div className="h-[520px] rounded-2xl border border-[color:var(--line)] overflow-hidden">
        <Canvas camera={{ position: [0, 9.5, 12.5], fov: 46 }} shadows>
          <color attach="background" args={["#0b1c2c"]} />
          <ambientLight intensity={0.5} />
          <directionalLight position={[6, 10, 4]} intensity={1.1} />
          <gridHelper args={[26, 26, "#24455e", "#16324a"]} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
            <planeGeometry args={[26, 26]} />
            <meshStandardMaterial color="#0e2136" />
          </mesh>
          <Core />
          {nodes.map((n) => (
            <NodeMesh key={n.id} node={n} onPick={(id) => { setNodes((prev) => prev.filter((x) => x.id !== id)); setCredits((c) => c + 1); }} />
          ))}
          {packets.filter((p) => !p.contained || true).slice(-40).map((p) => (
            <PacketMesh key={p.id} packet={p} />
          ))}
        </Canvas>
      </div>
      <p className="text-xs text-[#8fa5b5] mt-3">Click a node to refund it. Score formula: 100×contained − 60×missed − 40×unsafe + wave bonus. Best score is stored locally in the mastery tracker.</p>
    </div>
  );
}
