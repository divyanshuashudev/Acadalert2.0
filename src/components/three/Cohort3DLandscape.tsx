import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Send } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { StudentOverallSummary } from '../../types';
import {
  afterSoftwareDraw,
  attachStudioEnvironment,
  createFloorGridTexture,
  createStudioRenderer,
  detectSoftwareWebGl,
  disposeSceneResources,
} from './threeUtils';

export interface Cohort3DStudent extends StudentOverallSummary {
  simLowAtt: boolean;
  simLowMarks: boolean;
  needsAttention: boolean;
}

type CameraPreset = 'iso' | 'top' | 'cutoff';

const PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  iso: { pos: [8.8, 6.4, 9.2], target: [0, 0.8, 0] },
  top: { pos: [0.01, 13.5, 0.01], target: [0, 0, 0] },
  cutoff: { pos: [0.4, 3.2, 11.2], target: [0, 1.0, 0] },
};

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();

function mapAttToX(att: number): number {
  return THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(att, 35, 100), 35, 100, -4.6, 4.6);
}

function mapMarksToZ(marks: number): number {
  return THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(marks, 10, 100), 10, 100, 4.2, -4.2);
}

export function Cohort3DLandscape({
  students,
  attCutoff,
  passCutoff,
  sendingId,
  onSendParentAlert,
}: {
  students: Cohort3DStudent[];
  attCutoff: number;
  passCutoff: number;
  sendingId: string | null;
  onSendParentAlert: (student: Cohort3DStudent) => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [hoveredStudent, setHoveredStudent] = useState<Cohort3DStudent | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [preset, setPreset] = useState<CameraPreset>('iso');
  const [dockOpen, setDockOpen] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(false);

  const studentsRef = useRef(students);
  studentsRef.current = students;

  const selectedStudent = useMemo(
    () => students.find((s) => s.student_id === selectedId) || null,
    [students, selectedId],
  );

  const cutoffsRef = useRef({ att: attCutoff, pass: passCutoff });
  cutoffsRef.current = { att: attCutoff, pass: passCutoff };

  const autoOrbitRef = useRef(autoOrbit);
  autoOrbitRef.current = autoOrbit;

  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const cameraTransitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...PRESETS.iso.pos),
    target: new THREE.Vector3(...PRESETS.iso.target),
  });

  useEffect(() => {
    const p = PRESETS[preset];
    cameraTransitionRef.current = {
      active: true,
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
  }, [preset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGl();
    const renderer = createStudioRenderer(container, isSoftwareGl);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#080d1a');
    scene.fog = new THREE.Fog('#080d1a', 17, 38);

    const envTex = attachStudioEnvironment(renderer, scene);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 900) / (container.clientHeight || 420),
      0.1,
      80,
    );
    camera.position.set(...PRESETS.iso.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4.5;
    controls.maxDistance = 19;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.target.set(...PRESETS.iso.target);

    const onControlStart = () => {
      cameraTransitionRef.current.active = false;
      setAutoOrbit(false);
    };
    controls.addEventListener('start', onControlStart);

    // Chromatic Studio Lighting Rig
    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x1e1b4b, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 2.2);
    keyLight.position.set(8, 14, 7);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -7;
      keyLight.shadow.camera.right = 7;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xa855f7, 1.45);
    rimLight.position.set(-8, 6, -8);
    scene.add(rimLight);

    // Floor Grid
    const floorTex = createFloorGridTexture(renderer);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.78,
        metalness: 0.2,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    // Elevated Observatory Stage Deck
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(10.6, 0.14, 9.6),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.52,
        metalness: 0.42,
      }),
    );
    deck.position.y = 0.07;
    deck.receiveShadow = !isSoftwareGl;
    scene.add(deck);

    const deckFrame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(10.62, 0.145, 9.62)),
      new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.65 }),
    );
    deckFrame.position.y = 0.07;
    scene.add(deckFrame);

    // Dynamic Threshold Glass Walls + Crisp Glowing Floor Track Beams
    const attWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.045, 2.75, 9.2),
      new THREE.MeshPhysicalMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.5,
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    );
    attWall.position.set(mapAttToX(cutoffsRef.current.att), 1.52, 0);
    attWall.renderOrder = 2;
    scene.add(attWall);

    const attFloorBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.03, 9.2),
      new THREE.MeshBasicMaterial({ color: 0xfb7185 }),
    );
    attFloorBeam.position.set(attWall.position.x, 0.155, 0);
    scene.add(attFloorBeam);

    const passWall = new THREE.Mesh(
      new THREE.BoxGeometry(10.2, 2.75, 0.045),
      new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    passWall.position.set(0, 1.52, mapMarksToZ(cutoffsRef.current.pass));
    passWall.renderOrder = 2;
    scene.add(passWall);

    const passFloorBeam = new THREE.Mesh(
      new THREE.BoxGeometry(10.2, 0.03, 0.09),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    );
    passFloorBeam.position.set(0, 0.155, passWall.position.z);
    scene.add(passFloorBeam);

    // Composite Student Beacons via InstancedMeshes
    const MAX_STUDENTS = 120;
    const baseGeo = new THREE.CylinderGeometry(0.16, 0.19, 0.08, 6);
    const shaftGeo = new THREE.CylinderGeometry(0.108, 0.13, 1.0, 6);
    shaftGeo.translate(0, 0.5, 0);
    const capGeo = new THREE.OctahedronGeometry(0.135, 0);

    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.72,
    });
    const shaftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.45,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.15,
      metalness: 0.3,
      emissive: 0x222233,
    });

    const basesMesh = new THREE.InstancedMesh(baseGeo, baseMat, MAX_STUDENTS);
    const shaftsMesh = new THREE.InstancedMesh(shaftGeo, shaftMat, MAX_STUDENTS);
    const capsMesh = new THREE.InstancedMesh(capGeo, capMat, MAX_STUDENTS);

    basesMesh.castShadow = !isSoftwareGl;
    shaftsMesh.castShadow = !isSoftwareGl;
    basesMesh.frustumCulled = false;
    shaftsMesh.frustumCulled = false;
    capsMesh.frustumCulled = false;

    shaftsMesh.layers.enable(1);
    capsMesh.layers.enable(1);

    scene.add(basesMesh);
    scene.add(shaftsMesh);
    scene.add(capsMesh);

    // Smooth Per-Instance Height State (for smooth entrance & filter morphing)
    const currentHeights = new Float32Array(MAX_STUDENTS).fill(0.05);
    const currentScales = new Float32Array(MAX_STUDENTS).fill(1.0);

    // Raycasting
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let lastHoverCheck = 0;

    const pickStudent = (clientX: number, clientY: number): Cohort3DStudent | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointer.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([shaftsMesh, capsMesh], false);
      if (hits.length > 0 && typeof hits[0].instanceId === 'number') {
        return studentsRef.current[hits[0].instanceId] ?? null;
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;
      const hit = pickStudent(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      setHoveredStudent((prev) => (prev?.student_id === hit?.student_id ? prev : hit));
    };

    let downPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist > 6) return;
      const hit = pickStudent(e.clientX, e.clientY);
      if (hit) setSelectedId(hit.student_id);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 900;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    const scheduleRef = { id: 0 };
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      // Smoothly damp cutoff walls & floor guide beams to slider values
      const targetAttX = mapAttToX(cutoffsRef.current.att);
      const targetPassZ = mapMarksToZ(cutoffsRef.current.pass);

      attWall.position.x = THREE.MathUtils.damp(attWall.position.x, targetAttX, 9, dt);
      attFloorBeam.position.x = attWall.position.x;

      passWall.position.z = THREE.MathUtils.damp(passWall.position.z, targetPassZ, 9, dt);
      passFloorBeam.position.z = passWall.position.z;

      // Animate & Morph Student Beacons meaningfully
      const list = studentsRef.current.slice(0, MAX_STUDENTS);
      basesMesh.count = list.length;
      shaftsMesh.count = list.length;
      capsMesh.count = list.length;

      for (let i = 0; i < list.length; i++) {
        const st = list[i];
        const x = mapAttToX(st.overall_attendance_pct);
        const z = mapMarksToZ(st.overall_marks_avg_pct);
        const jitterX = ((i % 5) - 2) * 0.045;
        const jitterZ = ((Math.floor(i / 5) % 5) - 2) * 0.045;
        const px = x + jitterX;
        const pz = z + jitterZ;

        const targetH = 0.45 + (st.overall_marks_avg_pct / 100) * 1.9 + st.risk_probability * 0.45;
        const isSelected = st.student_id === selectedIdRef.current;
        const targetS = isSelected ? 1.35 : 1.0;

        currentHeights[i] = THREE.MathUtils.damp(currentHeights[i], targetH, 8, dt);
        currentScales[i] = THREE.MathUtils.damp(currentScales[i], targetS, 9, dt);

        const h = currentHeights[i];
        const s = currentScales[i];

        // Purposeful motion: only flagged / high-risk crowns hover-bob slightly to signal attention needed
        const isFlagged = st.simLowAtt || st.simLowMarks || st.risk_tier === 'High';
        const alertLift = isFlagged ? 0.12 + Math.sin(t * 2.8 + i * 0.7) * 0.07 : 0;

        _dummy.position.set(px, 0.18, pz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        basesMesh.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(px, 0.22, pz);
        _dummy.scale.set(s, h, s);
        _dummy.updateMatrix();
        shaftsMesh.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(px, 0.22 + h + 0.18 + alertLift, pz);
        _dummy.rotation.set(0, isFlagged ? t * 1.1 + i * 0.4 : i * 0.4, 0);
        _dummy.scale.setScalar(isSelected ? 1.55 : isFlagged ? 1.08 : 0.92);
        _dummy.updateMatrix();
        capsMesh.setMatrixAt(i, _dummy.matrix);

        if (isSelected) {
          _color.setHex(0x38bdf8);
        } else if (st.risk_tier === 'High' || (st.simLowAtt && st.simLowMarks)) {
          _color.setHex(0xf43f5e);
        } else if (st.simLowAtt || st.simLowMarks || st.risk_tier === 'Medium') {
          _color.setHex(0xf59e0b);
        } else if (st.overall_marks_avg_pct >= 78) {
          _color.setHex(0xa78bfa);
        } else {
          _color.setHex(0x10b981);
        }

        shaftsMesh.setColorAt(i, _color);
        capsMesh.setColorAt(i, _color);
      }

      basesMesh.instanceMatrix.needsUpdate = true;
      shaftsMesh.instanceMatrix.needsUpdate = true;
      capsMesh.instanceMatrix.needsUpdate = true;
      if (shaftsMesh.instanceColor) shaftsMesh.instanceColor.needsUpdate = true;
      if (capsMesh.instanceColor) capsMesh.instanceColor.needsUpdate = true;

      if (cameraTransitionRef.current.active) {
        _targetPos.copy(cameraTransitionRef.current.pos);
        _targetLook.copy(cameraTransitionRef.current.target);
        camera.position.lerp(_targetPos, 1 - Math.exp(-6 * dt));
        controls.target.lerp(_targetLook, 1 - Math.exp(-6 * dt));
        if (camera.position.distanceTo(_targetPos) < 0.04) {
          cameraTransitionRef.current.active = false;
        }
      }

      controls.autoRotate = !isSoftwareGl && autoOrbitRef.current;
      controls.autoRotateSpeed = 0.8;
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterSoftwareDraw(renderer, scheduleRef, tick);
      } else {
        scheduleRef.id = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(scheduleRef.id);
      clearTimeout(scheduleRef.id);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      envTex.dispose();
      disposeSceneResources(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const activeInspection = hoveredStudent || selectedStudent;

  return (
    <section className="glass-panel p-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-700/40">
        <div>
          <h3 className="text-base font-bold text-white">
            3D Cohort Risk &amp; Threshold Observatory
          </h3>
          <p className="text-xs text-slate-400">
            Elevated floating crowns identify flagged students · Drag sliders above to watch cutoff walls and beacons morph live
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono-code text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F43F5E]" />
            High Risk
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]" />
            Threshold Watch
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981]" />
            On Track
          </span>
        </div>
      </div>

      {/* Unobstructed 3D Viewport */}
      <div className="relative w-full h-[460px] bg-[#080D1A]">
        <div ref={mountRef} className="w-full h-full" />

        {/* Minimal Top-Left Readout Badge */}
        <div className="pointer-events-none absolute top-3.5 left-4 max-w-[360px] rounded-xl bg-[#0F172A]/95 border border-cyan-400/25 px-3.5 py-2.5 text-xs">
          {activeInspection ? (
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-semibold text-white">
                <span className="font-mono-code text-[#22D3EE]">
                  {activeInspection.institutional_id}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{activeInspection.full_name}</span>
              </div>
              <div className="font-mono-code text-[11px] text-slate-300 tabular-nums">
                Att {activeInspection.overall_attendance_pct.toFixed(1)}% · Marks{' '}
                {activeInspection.overall_marks_avg_pct.toFixed(1)}% · Risk{' '}
                {Math.round(activeInspection.risk_probability * 100)}% ({activeInspection.risk_tier})
              </div>
            </div>
          ) : (
            <div className="text-slate-300 font-mono-code text-[11px]">
              X: Attendance ({attCutoff}% wall) · Z: Marks ({passCutoff}% wall) · {students.length} beacons
            </div>
          )}
        </div>

        {/* Collapsible Bottom Control Dock */}
        <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center w-[min(760px,94%)] pointer-events-none">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#0F172A] border border-slate-600/50 text-[11px] font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
          >
            {dockOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
            <span>{dockOpen ? 'Hide 3D Controls' : 'Show 3D Controls'}</span>
          </button>

          {dockOpen && (
            <div className="pointer-events-auto w-full rounded-xl bg-[#0F172A]/95 border border-slate-600/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-xl">
              <div className="flex items-center gap-1.5">
                {(['iso', 'top', 'cutoff'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPreset(mode)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      preset === mode
                        ? 'bg-gradient-to-r from-[#22D3EE] to-[#3B82F6] text-slate-950 font-semibold'
                        : 'bg-[#16223B] text-slate-200 hover:text-white border border-slate-700/60'
                    }`}
                  >
                    {mode === 'iso' ? '3D Isometric' : mode === 'top' ? 'Matrix Top' : 'Cutoff View'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setAutoOrbit((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    autoOrbit
                      ? 'bg-[#8B5CF6]/25 text-[#C4B5FD] border border-[#8B5CF6]/50'
                      : 'bg-[#16223B] text-slate-200 hover:text-white border border-slate-700/60'
                  }`}
                >
                  Auto-Orbit
                </button>
              </div>

              <div className="flex items-center gap-2">
                {selectedStudent && (selectedStudent.simLowAtt || selectedStudent.simLowMarks) && (
                  <button
                    type="button"
                    disabled={sendingId === selectedStudent.student_id}
                    onClick={() => onSendParentAlert(selectedStudent)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F43F5E] hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Send size={12} />
                    <span>
                      {sendingId === selectedStudent.student_id
                        ? 'Sending...'
                        : `Warn ${selectedStudent.institutional_id} Parent`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(null);
                    setPreset('iso');
                    cameraTransitionRef.current = {
                      active: true,
                      pos: new THREE.Vector3(...PRESETS.iso.pos),
                      target: new THREE.Vector3(...PRESETS.iso.target),
                    };
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#16223B] hover:bg-slate-800 border border-slate-700/60 text-xs text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw size={12} />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
