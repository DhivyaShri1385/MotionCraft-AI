import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ContactShadows, Environment, Html, OrbitControls, useAnimations, useGLTF, useProgress } from "@react-three/drei";
import { Activity, AlertCircle, ArrowRight, Box, Download, Grid2X2, Pause, Play, RotateCcw, Upload, UserRound, Video } from "lucide-react";
import "../styles/AnimationStudio.css";
import "../styles/studio-controls.css";

const MODEL_URL = "/models/Ch33_nonPBR.glb";
const RIG_SEGMENTS = [
  ["mixamorig7:Spine", "mixamorig7:Spine1", "mid_hip", "mid_torso"],
  ["mixamorig7:Spine1", "mixamorig7:Spine2", "mid_torso", "mid_shoulder"],
  ["mixamorig7:LeftShoulder", "mixamorig7:LeftArm", "mid_shoulder", "left_shoulder"],
  ["mixamorig7:RightShoulder", "mixamorig7:RightArm", "mid_shoulder", "right_shoulder"],
  ["mixamorig7:LeftArm", "mixamorig7:LeftForeArm", "left_shoulder", "left_elbow"],
  ["mixamorig7:LeftForeArm", "mixamorig7:LeftHand", "left_elbow", "left_wrist"],
  ["mixamorig7:RightArm", "mixamorig7:RightForeArm", "right_shoulder", "right_elbow"],
  ["mixamorig7:RightForeArm", "mixamorig7:RightHand", "right_elbow", "right_wrist"],
  ["mixamorig7:LeftUpLeg", "mixamorig7:LeftLeg", "left_hip", "left_knee"],
  ["mixamorig7:LeftLeg", "mixamorig7:LeftFoot", "left_knee", "left_ankle"],
  ["mixamorig7:LeftFoot", "mixamorig7:LeftToeBase", "left_ankle", "left_foot_index"],
  ["mixamorig7:RightUpLeg", "mixamorig7:RightLeg", "right_hip", "right_knee"],
  ["mixamorig7:RightLeg", "mixamorig7:RightFoot", "right_knee", "right_ankle"],
  ["mixamorig7:RightFoot", "mixamorig7:RightToeBase", "right_ankle", "right_foot_index"],
  ["mixamorig7:Neck", "mixamorig7:Head", "mid_shoulder", "head"],
];

function makeLandmarkMap(frame) {
  const points = new Map(frame.landmarks.filter((point) => point.world && point.visibility >= 0.25).map((point) => [point.name, point]));
  const midpoint = (name, a, b) => {
    const first = points.get(a), second = points.get(b);
    if (!first || !second) return;
    points.set(name, {
      visibility: Math.min(first.visibility, second.visibility),
      world: { x: (first.world.x + second.world.x) / 2, y: (first.world.y + second.world.y) / 2, z: (first.world.z + second.world.z) / 2 },
      normalized: { x: (first.normalized.x + second.normalized.x) / 2, y: (first.normalized.y + second.normalized.y) / 2 },
    });
  };
  midpoint("mid_hip", "left_hip", "right_hip");
  midpoint("mid_shoulder", "left_shoulder", "right_shoulder");
  midpoint("mid_torso", "mid_hip", "mid_shoulder");
  midpoint("head", "left_ear", "right_ear");
  return points;
}

function firstPoseTime(data) {
  const fps = Number(data?.metadata?.sampled_fps) || 15;
  const firstPose = data?.frames?.findIndex((frame) => frame.landmarks?.some((point) => point.world && point.visibility >= 0.25)) ?? -1;
  return firstPose < 0 ? 0 : firstPose / fps;
}

function poseAtTime(data, time, fps) {
  const frames = data?.frames;
  if (!frames?.length) return null;
  const index = Math.min(frames.length - 1, Math.max(0, Math.floor(time * fps)));
  for (let current = index; current >= 0; current -= 1) {
    if (frames[current]?.landmarks?.some((point) => point.world && point.visibility >= 0.25)) return frames[current];
  }
  return frames.find((frame) => frame.landmarks?.some((point) => point.world && point.visibility >= 0.25)) || null;
}

function clipHasMotion(clip) {
  return clip.tracks.some((track) => {
    const stride = track.getValueSize();
    for (let index = stride; index < track.values.length; index += 1) {
      if (Math.abs(track.values[index] - track.values[index % stride]) > 0.0001) return true;
    }
    return false;
  });
}

function ModelLoader() {
  const { progress } = useProgress();
  return <Html center><div className="studio-loading">Loading character · {Math.round(progress)}%</div></Html>;
}

function Character({ playing, wireframe, skeletonVisible, onInfo, onDuration, actionRef, motionFrame }) {
  const root = useRef();
  const { scene, animations } = useGLTF(MODEL_URL);
  const { actions, names } = useAnimations(animations, root);
  const movingNames = useMemo(() => animations.filter(clipHasMotion).map((clip) => clip.name), [animations]);
  const bones = useMemo(() => {
    const result = [];
    scene.traverse((item) => { if (item.isBone) result.push(item.name); });
    return [...new Set(result)];
  }, [scene]);
  const meshCount = useMemo(() => {
    let count = 0; scene.traverse((item) => { if (item.isMesh) count += 1; }); return count;
  }, [scene]);
  const boneRefs = useRef([]);
  const motionFrameRef = useRef(motionFrame);
  const motionOrigin = useRef(null);
  const skeletonHelper = useMemo(() => {
    const helper = new THREE.SkeletonHelper(scene);
    helper.material.color.set("#79e0c1");
    return helper;
  }, [scene]);
  useEffect(() => { motionFrameRef.current = motionFrame; }, [motionFrame]);
  useEffect(() => { skeletonHelper.visible = skeletonVisible; }, [skeletonHelper, skeletonVisible]);

  useEffect(() => { onInfo({ bones: bones.length, meshes: meshCount, clips: movingNames, embeddedClips: names.length }); }, [bones, meshCount, names.length, movingNames, onInfo]);
  useEffect(() => {
    const action = movingNames.length ? actions[movingNames[0]] : null;
    actionRef.current = action || null;
    if (!action) return;
    action.reset(); action.setLoop(2201, Infinity); action.clampWhenFinished = false;
    action.play(); action.paused = !playing; onDuration(action.getClip().duration);
    return () => { action.stop(); actionRef.current = null; };
  }, [actions, movingNames, actionRef, onDuration]);
  useEffect(() => { if (actionRef.current) actionRef.current.paused = !playing; }, [playing, actionRef]);
  useEffect(() => {
    const byName = new Map();
    scene.traverse((item) => { if (item.isBone) byName.set(item.name, item); });
    root.current?.updateMatrixWorld(true);
    boneRefs.current = RIG_SEGMENTS.flatMap(([boneName, childName, from, to]) => {
      const bone = byName.get(boneName);
      const child = byName.get(childName);
      if (!bone || !child) return [];
      const start = bone.getWorldPosition(new THREE.Vector3());
      const end = child.getWorldPosition(new THREE.Vector3());
      return [{ bone, restLocal: bone.quaternion.clone(), restWorld: bone.getWorldQuaternion(new THREE.Quaternion()), direction: end.sub(start).normalize(), from, to }];
    });
  }, [scene]);
  useFrame(() => {
    if (!boneRefs.current.length) return;
    const frame = motionFrameRef.current;
    if (!frame?.landmarks?.length) return;
    for (const item of boneRefs.current) item.bone.quaternion.copy(item.restLocal);
    root.current?.updateMatrixWorld(true);
    const landmarks = makeLandmarkMap(frame);
    const hips = landmarks.get("mid_hip");
    if (hips) {
      if (!motionOrigin.current) motionOrigin.current = { x: hips.normalized.x, y: hips.normalized.y };
      root.current.position.x = THREE.MathUtils.clamp((hips.normalized.x - motionOrigin.current.x) * 2.2, -1.8, 1.8);
      root.current.position.y = THREE.MathUtils.clamp((motionOrigin.current.y - hips.normalized.y) * 2.2, -1.2, 1.2);
    }
    for (const item of boneRefs.current) {
      const from = landmarks.get(item.from), to = landmarks.get(item.to);
      if (!from || !to) continue;
      const target = new THREE.Vector3(to.world.x - from.world.x, to.world.y - from.world.y, -(to.world.z - from.world.z));
      if (target.lengthSq() < 1e-8) continue;
      target.normalize();
      const delta = new THREE.Quaternion().setFromUnitVectors(item.direction, target);
      const desiredWorld = delta.multiply(item.restWorld.clone());
      const parentWorld = item.bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      item.bone.quaternion.copy(parentWorld.multiply(desiredWorld));
      item.bone.updateWorldMatrix(true, true);
    }
    root.current?.updateMatrixWorld(true);
  });
  useEffect(() => {
    const restore = [];
    scene.traverse((item) => {
      if (!item.isMesh) return;
      for (const material of (Array.isArray(item.material) ? item.material : [item.material])) {
        if (material) { restore.push([material, material.wireframe]); material.wireframe = wireframe; material.needsUpdate = true; }
      }
    });
    return () => restore.forEach(([material, value]) => { material.wireframe = value; material.needsUpdate = true; });
  }, [scene, wireframe]);
  return <group ref={root}><primitive object={scene}/><primitive object={skeletonHelper}/></group>;
}

useGLTF.preload(MODEL_URL);

export default function AnimationStudio({ video, motionResult, setActivePage }) {
  const controls = useRef();
  const actionRef = useRef(null);
  const jsonInput = useRef();
  const [playing, setPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [skeletonVisible, setSkeletonVisible] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [grid, setGrid] = useState(true);
  const [character, setCharacter] = useState({ bones: 0, meshes: 0, clips: [], embeddedClips: 0 });
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [motion, setMotion] = useState(null);
  const [motionData, setMotionData] = useState(null);
  const [motionError, setMotionError] = useState("");
  const motionUrl = useMemo(() => motion?.file ? URL.createObjectURL(motion.file) : "", [motion]);
  useEffect(() => () => { if (motionUrl) URL.revokeObjectURL(motionUrl); }, [motionUrl]);
  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setInterval(() => {
      const current = actionRef.current;
      if (current) setTime(current.time % (current.getClip().duration || 1));
      else if (duration > 0) setTime((value) => (value + 0.1 * playbackSpeed) % duration);
    }, 100);
    return () => window.clearInterval(timer);
  }, [playing, duration, playbackSpeed]);
  useEffect(() => {
    if (!motionResult?.motion_url) { setMotionData(null); return undefined; }
    let cancelled = false;
    fetch(motionResult.motion_url).then(async (response) => {
      if (!response.ok) throw new Error(`Motion data request failed (${response.status}).`);
      return response.json();
    }).then((data) => {
      if (!cancelled && data?.schema === "motioncraft.pose.v1" && Array.isArray(data.frames)) {
        setMotionData(data);
        setMotion({ file: null, keys: Object.keys(data), rootType: "object", filename: "Generated pose data", size: 0 });
        const fps = Number(data.metadata?.sampled_fps) || 15;
        setDuration(data.frames.length / fps); setTime(firstPoseTime(data));
      }
    }).catch((error) => { if (!cancelled) setMotionError(error.message); });
    return () => { cancelled = true; };
  }, [motionResult]);
  const updateCharacter = useCallback((value) => setCharacter(value), []);
  const updateDuration = useCallback((value) => setDuration(value), []);
  const seek = (value) => { setTime(value); if (actionRef.current) actionRef.current.time = value; };
  const resetPlayback = () => {
    setPlaying(false);
    const start = firstPoseTime(motionData);
    setTime(start);
    if (actionRef.current) actionRef.current.time = start;
  };
  const loadMotion = async (file) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object") throw new Error("The JSON root must be an object or array.");
      setMotion({ file, keys: Array.isArray(parsed) ? [] : Object.keys(parsed), rootType: Array.isArray(parsed) ? "array" : "object" });
      setMotionData(parsed?.schema === "motioncraft.pose.v1" && Array.isArray(parsed.frames) ? parsed : null);
      if (parsed?.schema === "motioncraft.pose.v1" && Array.isArray(parsed.frames)) {
        setDuration(parsed.frames.length / (Number(parsed.metadata?.sampled_fps) || 15));
        setTime(firstPoseTime(parsed));
      }
      setMotionError(""); setPlaying(false);
      if (!parsed?.schema || !Array.isArray(parsed.frames)) setTime(0);
    } catch (cause) { setMotion(null); setMotionError(`Could not read motion JSON: ${cause.message}`); }
  };
  const motionFps = Number(motionData?.metadata?.sampled_fps) || 15;
  const motionFrame = poseAtTime(motionData, time, motionFps);
  const hasPlayback = character.clips.length > 0 || Boolean(motionData?.frames?.length);
  const formatTime = (value) => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`;

  return <div className="animation-studio">
    <header className="studio-heading"><div><span className="studio-eyebrow">MOTIONCRAFT WORKSPACE / 3D</span><h1>3D Animation Studio</h1><p>Inspect the included humanoid asset and its embedded animation clips.</p></div><button className="secondary-button" onClick={() => jsonInput.current?.click()}><Upload size={16}/> Load motion JSON</button><input ref={jsonInput} hidden type="file" accept="application/json,.json" onChange={(event) => loadMotion(event.target.files?.[0])}/></header>
    <div className="studio-workspace">
      <section className="viewport-panel"><div className="viewport-toolbar"><span><Activity size={15}/> CHARACTER VIEWPORT</span><div><button className={grid ? "selected" : ""} title="Toggle grid" onClick={() => setGrid(!grid)}><Grid2X2 size={16}/></button><button className={wireframe ? "selected" : ""} title="Toggle wireframe" onClick={() => setWireframe(!wireframe)}><Box size={16}/></button><button className={skeletonVisible ? "selected" : ""} title="Toggle skeleton" onClick={() => setSkeletonVisible(!skeletonVisible)}><UserRound size={16}/></button><button title="Reset camera" onClick={() => controls.current?.reset()}><RotateCcw size={16}/></button></div></div>
        <div className="character-viewport"><Canvas camera={{ position: [3.2, 2.2, 5.2], fov: 40 }} dpr={[1, 1.5]} shadows><color attach="background" args={["#111521"]}/><ambientLight intensity={1.4}/><directionalLight position={[4, 7, 5]} intensity={2.5} castShadow/><Suspense fallback={<ModelLoader/>}><Character playing={playing} wireframe={wireframe} skeletonVisible={skeletonVisible} onInfo={updateCharacter} onDuration={updateDuration} actionRef={actionRef} motionFrame={motionFrame}/><Environment preset="city"/><ContactShadows position={[0, -1.65, 0]} opacity={0.34} scale={8} blur={2}/></Suspense>{grid && <gridHelper args={[10, 20, "#7355c5", "#272d3e"]} position={[0, -1.68, 0]}/>}<OrbitControls ref={controls} target={[0, 0.1, 0]} enableDamping minDistance={2} maxDistance={9}/></Canvas><span className="viewport-label">CH33 · GLB CHARACTER</span></div>
        <div className="clip-controls"><div className="clip-buttons"><button className="play-button" disabled={!hasPlayback} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={16}/> : <Play size={16}/>} {playing ? "Pause" : "Play"}</button><button className="secondary-button" disabled={!hasPlayback} onClick={resetPlayback}><RotateCcw size={15}/> Stop / reset</button><label className="speed-control">Speed<select value={playbackSpeed} onChange={(event) => setPlaybackSpeed(Number(event.target.value))}>{[0.25, 0.5, 1, 1.5, 2].map((speed) => <option key={speed} value={speed}>{speed}×</option>)}</select></label></div><span>{motionData ? `Captured pose · frame ${motionFrame?.frame_index ?? 0}` : character.clips.length ? character.clips[0] : character.embeddedClips ? "No moving embedded clips" : "Waiting for motion data"}</span><label><span>{formatTime(time)}</span><input aria-label="Animation timeline" type="range" min="0" max={duration || 1} step="0.01" value={Math.min(time, duration || 0)} disabled={!duration} onChange={(event) => seek(Number(event.target.value))}/><span>{formatTime(duration)}</span></label></div>
      </section>
      <aside className="studio-sidebar"><section className="studio-card"><h2><UserRound size={16}/> Character details</h2><div className="detail-row"><span>Asset</span><b>Ch33_nonPBR.glb</b></div><div className="detail-row"><span>Skeleton bones</span><b>{character.bones || "Loading…"}</b></div><div className="detail-row"><span>Meshes</span><b>{character.meshes || "Loading…"}</b></div><div className="detail-row"><span>Embedded clips</span><b>{character.embeddedClips}</b></div><div className="detail-row"><span>Moving clips</span><b>{character.clips.length}</b></div></section>
        <section className="studio-card"><h2><Activity size={16}/> Motion data</h2>{motion ? <><div className="detail-row"><span>File</span><b>{motion.file?.name || motion.filename}</b></div><div className="detail-row"><span>Frames</span><b>{motionData?.frames?.length ?? "—"}</b></div><div className="detail-row"><span>Landmarks</span><b>{motionData?.metadata?.landmark_count ?? "—"}</b></div><div className="detail-row"><span>JSON root</span><b>{motion.rootType}</b></div><div className="json-keys"><span>Root keys</span><code>{motion.keys.length ? motion.keys.join(", ") : "Array root"}</code></div><a className="download-link" href={motionResult?.motion_url || motionUrl} download={motion.file?.name || `${video?.id || "motion"}_motion.json`}><Download size={15}/> Download loaded JSON</a></> : <p className="muted-copy">Run pose processing from Motion Capture or load a compatible motion JSON file.</p>}{motionError && <p className="studio-error"><AlertCircle size={14}/>{motionError}</p>}</section>
      </aside>
    </div>
    <section className="studio-video-panel"><div className="studio-video-heading"><div><span className="studio-eyebrow">SOURCE FOOTAGE</span><h2>{video?.filename || "No video uploaded"}</h2><p>Original uploaded video, streamed directly from the backend.</p></div>{!video?.url && <button className="secondary-button" onClick={() => setActivePage("Motion Capture")}><Video size={16}/> Go to Motion Capture <ArrowRight size={15}/></button>}</div>{video?.url ? <video key={video.url} src={video.url} controls preload="metadata" playsInline/> : <div className="studio-video-empty"><Video size={22}/><span>Upload a video to make it available in this workspace.</span></div>}<div className="studio-video-note">The character preview is driven by sampled pose landmarks. The annotated output is shown separately below.</div></section>
    {motionResult?.preview_url && <section className="studio-video-panel"><div className="studio-video-heading"><div><span className="studio-eyebrow">POSE OUTPUT</span><h2>Annotated pose preview</h2><p>{motionResult.metadata.detected_frame_count} of {motionResult.metadata.processed_frame_count} sampled frames contain a detected person.</p></div></div><video src={motionResult.preview_url} controls preload="metadata" playsInline/></section>}
    <p className="studio-disclaimer">Motion retargeting maps MediaPipe shoulder, elbow, wrist, hip, knee, and ankle directions onto the matching Mixamo arm and leg bones. The 3D preview uses the generated pose timeline; untracked frames retain the character's rest pose.</p>
  </div>;
}
